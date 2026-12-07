import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
export type ToolCallView = { name: string; args: Json; output: Json };
export type ChatMsg = { id: string; role: "user" | "assistant"; content: string; tools: ToolCallView[] };

// 每个对话只属于创建它的账号
export const listThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("chat_threads").select("id,title,updated_at").eq("owner_id", context.userId).order("updated_at", { ascending: false }).limit(100);
    return data ?? [];
  });

export const createThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("chat_threads").insert({ owner_id: context.userId }).select("id").single();
    if (error || !data) throw new Error("新建对话失败");
    return { id: data.id };
  });

export const getThread = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("chat_threads").select("id,title").eq("id", data.id).eq("owner_id", context.userId).maybeSingle();
    if (!t) return null;
    const { data: msgs, error } = await supabaseAdmin.from("chat_messages").select("id,role,content,tools").eq("thread_id", data.id).order("created_at");
    if (error) throw new Error("读取对话失败");
    return {
      ...t,
      messages: (msgs ?? []).map((m) => ({ id: m.id, role: m.role === "user" ? "user" : "assistant", content: m.content, tools: (m.tools ?? []) as ToolCallView[] }) as ChatMsg),
    };
  });

export const deleteThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("chat_threads").delete().eq("id", data.id).eq("owner_id", context.userId);
    if (error) throw new Error("删除失败");
    return { ok: true };
  });
