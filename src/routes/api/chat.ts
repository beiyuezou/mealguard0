import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const body = z.object({ threadId: z.string().uuid(), message: z.string().min(1).max(2000), language: z.enum(["zh", "en"]).optional() });

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { userIdFromRequest } = await import("@/lib/auth.server");
        const userId = await userIdFromRequest(request);
        if (!userId) return new Response("unauthorized", { status: 401 });
        const parsed = body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("bad request", { status: 400 });
        const { threadId, message, language } = parsed.data;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
        const { SYSTEM_PROMPT, TOOLS, runTool, redact } = await import("@/lib/agent.server");

        const { data: thread } = await supabaseAdmin.from("chat_threads").select("id,title").eq("id", threadId).eq("owner_id", userId).maybeSingle();
        if (!thread) return new Response("not found", { status: 404 });
        const { data: history } = await supabaseAdmin.from("chat_messages").select("role,content").eq("thread_id", threadId).order("created_at");
        const ins = await supabaseAdmin.from("chat_messages").insert({ thread_id: threadId, role: "user", content: message });
        if (ins.error) return new Response("save failed", { status: 500 });
        if ((history ?? []).length === 0) await supabaseAdmin.from("chat_threads").update({ title: message.slice(0, 24) }).eq("id", threadId);

        const enc = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
            let text = "";
            const toolLog: { name: string; args: unknown; output: unknown }[] = [];
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const input: any[] = [
              ...(history ?? []).map((h) => ({ role: h.role === "user" ? "user" : "assistant", content: h.content })),
              { role: "user", content: message },
            ];
            try {
              for (let round = 0; round < 6; round++) {
                const s = await streamResponse({ model: "openai/gpt-6-astra", instructions: language === "en" ? `${SYSTEM_PROMPT}\n\nThe user has switched the interface to English: answer in English (keep canteen names, dataset names and the citation tag content as returned by tools).` : SYSTEM_PROMPT, input, tools: TOOLS });
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let output: any[] = [];
                for await (const ev of s) {
                  if (ev.type === "response.output_text.delta") {
                    text += ev.delta;
                    send({ type: "text", delta: ev.delta });
                  } else if (ev.type === "response.completed") {
                    output = ev.response.output ?? [];
                  }
                }
                const calls = output.filter((o) => o.type === "function_call");
                if (calls.length === 0) break;
                input.push(...output);
                for (const c of calls) {
                  let args: Record<string, unknown> = {};
                  try { args = JSON.parse(c.arguments || "{}"); } catch { /* keep empty */ }
                  send({ type: "tool-start", name: c.name, args });
                  const result = await runTool(c.name, args).catch(() => ({ error: "工具执行失败" }));
                  toolLog.push({ name: c.name, args, output: result });
                  send({ type: "tool-end", name: c.name, output: result });
                  input.push({ type: "function_call_output", call_id: c.call_id, output: JSON.stringify(result) });
                }
                if (text) text += "\n\n";
              }
              const content = redact(text.trim());
              const saved = await supabaseAdmin.from("chat_messages").insert({ thread_id: threadId, role: "assistant", content, tools: toolLog as never });
              if (saved.error) console.error("save assistant failed", saved.error);
              await supabaseAdmin.from("chat_threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
              send({ type: "done" });
            } catch (e) {
              console.error(e instanceof GatewayError ? { code: e.code, status: e.httpStatus, ids: e.ids } : e);
              const msg = e instanceof GatewayError && e.httpStatus === 402 ? "AI 额度不足，请在工作区充值后再试。" : e instanceof GatewayError && e.httpStatus === 429 ? "请求太频繁，请稍后再试。" : "AI 暂时没有响应，请稍后重试。";
              send({ type: "error", message: msg });
            } finally {
              controller.close();
            }
          },
        });
        return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
      },
    },
  },
});
