import { createFileRoute, redirect, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { createThread, deleteThread, listThreads } from "@/lib/chat.functions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/components/language-provider";

export const threadsQuery = queryOptions({ queryKey: ["threads"], queryFn: () => listThreads() });

export const Route = createFileRoute("/chat")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(threadsQuery),
  head: () => ({
    meta: [
      { title: "AI 对话 · MealSafe" },
      { name: "description", content: "用自然语言询问食堂体检数据，回答附出处与数据截止时间。" },
      { property: "og:title", content: "AI 对话 · MealSafe" },
      { property: "og:description", content: "向 MealSafe 提问" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatLayout,
  errorComponent: () => <Msg zh="对话列表加载失败" en="Could not load conversations" />,
  notFoundComponent: () => <Msg zh="未找到对话" en="Conversation not found" />,
});

function Msg({ zh, en }: { zh: string; en: string }) {
  const { t } = useLanguage();
  return <div className="p-10 text-center text-muted-foreground">{t(zh, en)}</div>;
}

function ChatLayout() {
  const { t: tr } = useLanguage();
  const { data: threads } = useQuery(threadsQuery);
  const params = useParams({ strict: false });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const create = useServerFn(createThread);
  const del = useServerFn(deleteThread);
  const newThread = useMutation({
    mutationFn: () => create(),
    onSuccess: async ({ id }) => {
      await qc.invalidateQueries({ queryKey: ["threads"] });
      navigate({ to: "/chat/$threadId", params: { threadId: id } });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: async (_r, id) => {
      await qc.invalidateQueries({ queryKey: ["threads"] });
      if (params.threadId === id) navigate({ to: "/chat" });
    },
  });
  return (
    <div className="mx-auto grid h-[calc(100dvh-3.5rem)] max-w-7xl grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden flex-col border-r border-border bg-sidebar md:flex">
        <div className="p-3">
          <Button className="w-full" onClick={() => newThread.mutate()} disabled={newThread.isPending}><Plus className="size-4" />{tr("新对话", "New chat")}</Button>
        </div>
        <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3 text-sm">
          {(threads ?? []).map((t) => (
            <li key={t.id} className={cn("group flex items-center rounded-md", params.threadId === t.id ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-muted")}>
              <Link to="/chat/$threadId" params={{ threadId: t.id }} className="min-w-0 flex-1 truncate px-3 py-2">{t.title}</Link>
              <button type="button" aria-label={tr("删除对话", "Delete conversation")} onClick={() => remove.mutate(t.id)} className="mr-1 rounded p-1.5 text-muted-foreground opacity-60 hover:bg-background hover:text-destructive hover:opacity-100">
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
          {threads?.length === 0 && <li className="px-3 py-2 text-muted-foreground">{tr("还没有对话", "No conversations yet")}</li>}
        </ul>
      </aside>
      <div className="min-h-0 min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
