import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { BarChart3, Database, GitCompare, Search, TrendingUp, FileText } from "lucide-react";
import { getThread, type ChatMsg, type Json } from "@/lib/chat.functions";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { BrandMark } from "@/components/checkup";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/components/language-provider";

const threadQuery = (id: string) =>
  queryOptions({
    queryKey: ["thread", id],
    queryFn: async () => {
      const t = await getThread({ data: { id } });
      if (!t) throw notFound();
      return t;
    },
  });

export const Route = createFileRoute("/chat/$threadId")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { q?: string } => (typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
  loader: ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.threadId)) throw notFound();
    return context.queryClient.ensureQueryData(threadQuery(params.threadId));
  },
  component: ThreadPage,
  errorComponent: () => <Msg zh="对话加载失败" en="Could not load the conversation" />,
  notFoundComponent: () => <Msg zh="这个对话不存在或已删除" en="This conversation does not exist or was deleted" />,
});

function Msg({ zh, en }: { zh: string; en: string }) {
  const { t } = useLanguage();
  return <div className="p-10 text-center text-muted-foreground">{t(zh, en)}</div>;
}

const TOOL_LABEL: Record<string, { label: string; en: string; icon: typeof Search }> = {
  data_status: { label: "查看数据接入情况", en: "Check connected data", icon: Database },
  search_canteen: { label: "查找食堂", en: "Find canteen", icon: Search },
  get_profile: { label: "查询食堂档案", en: "Read canteen record", icon: FileText },
  rank: { label: "生成排行", en: "Build ranking", icon: BarChart3 },
  compare: { label: "对比两家食堂", en: "Compare two canteens", icon: GitCompare },
  trend: { label: "查看趋势", en: "View trend", icon: TrendingUp },
  reconcile: { label: "核对三条对账规则", en: "Check reconciliation rules", icon: GitCompare },
  trace_chain: { label: "对账排行", en: "Reconciliation ranking", icon: BarChart3 },
  parent_view: { label: "生成家长版小结", en: "Parent summary", icon: FileText },
  graph_relations: { label: "查询关系图", en: "Query relationship graph", icon: GitCompare },
};

function ThreadPage() {
  const { threadId } = Route.useParams();
  return <ChatWindow key={threadId} threadId={threadId} />;
}

function ChatWindow({ threadId }: { threadId: string }) {
  const { t: tr, language } = useLanguage();
  const { data } = useSuspenseQuery(threadQuery(threadId));
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const [messages, setMessages] = useState<ChatMsg[]>(data.messages);
  const [status, setStatus] = useState<"ready" | "submitted" | "streaming" | "error">("ready");
  const [text, setText] = useState("");
  const sentInitial = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const send = async (message: string) => {
    if (!message.trim() || status === "submitted" || status === "streaming") return;
    const aId = crypto.randomUUID();
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", content: message, tools: [] }, { id: aId, role: "assistant", content: "", tools: [] }]);
    setStatus("submitted");
    const patch = (f: (m: ChatMsg) => ChatMsg) => setMessages((all) => all.map((m) => (m.id === aId ? f(m) : m)));
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ threadId, message, language }) });
      if (!res.ok || !res.body) throw new Error("请求失败");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as { type: string; delta?: string; name?: string; args?: Json; output?: Json; message?: string };
          setStatus("streaming");
          if (ev.type === "text") patch((m) => ({ ...m, content: m.content + (ev.delta ?? "") }));
          else if (ev.type === "tool-start") patch((m) => ({ ...m, content: m.content ? m.content + "\n\n" : m.content, tools: [...m.tools, { name: ev.name ?? "", args: ev.args ?? null, output: null }] }));
          else if (ev.type === "tool-end") patch((m) => ({ ...m, tools: m.tools.map((t, i) => (i === m.tools.length - 1 ? { ...t, output: ev.output ?? null } : t)) }));
          else if (ev.type === "error") patch((m) => ({ ...m, content: m.content + `\n\n> ${ev.message ?? tr("出错了", "Something went wrong")}` }));
        }
      }
      setStatus("ready");
    } catch {
      patch((m) => ({ ...m, content: m.content + `\n\n> ${tr("网络中断，请重试。", "Connection lost, please try again.")}` }));
      setStatus("error");
    } finally {
      qc.invalidateQueries({ queryKey: ["threads"] });
      qc.invalidateQueries({ queryKey: ["thread", threadId] });
      inputRef.current?.focus();
    }
  };

  useEffect(() => {
    inputRef.current?.focus();
    if (q && !sentInitial.current && data.messages.length === 0) {
      sentInitial.current = true;
      navigate({ search: {}, replace: true });
      void send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy = status === "submitted" || status === "streaming";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 py-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <BrandMark className="size-12" />
              <p className="font-medium">{tr("问我任何关于食堂体检数据的问题", "Ask me anything about canteen checkup data")}</p>
              <p className="text-sm text-muted-foreground">{tr("所有数字由系统计算，我只负责解释，并标注出处。", "All numbers are computed by the system; I only explain them and cite sources.")}</p>
            </div>
          )}
          {messages.map((m, idx) => (
            <Message key={m.id} from={m.role}>
              <MessageContent className={m.role === "user" ? "bg-primary text-primary-foreground" : "bg-transparent p-0"}>
                {m.role === "assistant" && m.tools.map((t, i) => {
                  const m0 = TOOL_LABEL[t.name];
                  const meta = { label: m0 ? tr(m0.label, m0.en) : t.name, icon: m0?.icon ?? Search };
                  const Icon = meta.icon;
                  return (
                    <Tool key={i} defaultOpen={false} className="mb-2">
                      <ToolHeader type="dynamic-tool" toolName={t.name} title={meta.label} state={t.output == null ? "input-available" : "output-available"} />
                      <ToolContent>
                        <div className="flex items-center gap-2 px-4 pt-3 text-xs text-muted-foreground"><Icon className="size-3.5" />{meta.label}</div>
                        <ToolInput input={t.args} />
                        <ToolOutput output={t.output as never} errorText={undefined} />
                      </ToolContent>
                    </Tool>
                  );
                })}
                {m.role === "assistant" ? (
                  m.content ? <><MessageResponse>{m.content}</MessageResponse><p className="mt-2 text-xs text-muted-foreground">{tr("由 AI 生成，仅供参考 · 数据来源：浙江省公共数据开放平台", "AI-generated, for reference only · Source: Zhejiang Public Data Open Platform")}</p></> : busy && idx === messages.length - 1 ? <Shimmer>{tr("MealSafe 正在查数据…", "MealSafe is checking the data…")}</Shimmer> : null
                ) : (
                  <span className="whitespace-pre-wrap">{m.content}</span>
                )}
              </MessageContent>
            </Message>
          ))}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <PromptInput
          onSubmit={(msg) => {
            const v = msg.text.trim();
            if (!v) return;
            setText("");
            void send(v);
          }}
        >
          <PromptInputTextarea ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("例如：这家食堂 3 月为什么是黄灯？", "e.g. Why was this canteen yellow in March?")} />
          <PromptInputFooter className="justify-end">
            <PromptInputSubmit status={status} disabled={busy || !text.trim()} />
          </PromptInputFooter>
        </PromptInput>
        <p className="mt-2 text-center text-xs text-muted-foreground">{tr("风险是线索不是处罚结论 · 数据为历史记录", "Risks are leads, not penalties · Historical data")}</p>
      </div>
    </div>
  );
}
