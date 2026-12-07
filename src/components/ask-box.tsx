import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { createThread } from "@/lib/chat.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BrandMark } from "./checkup";
import { supabase } from "@/integrations/supabase/client";

export function AskBox({ suggestions, context }: { suggestions: string[]; context?: string }) {
  const navigate = useNavigate();
  const create = useServerFn(createThread);
  const [text, setText] = useState("");
  const m = useMutation({
    mutationFn: async (q: string) => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return { id: null, q };
      return { ...(await create()), q };
    },
    onSuccess: ({ id, q }) => (id ? navigate({ to: "/chat/$threadId", params: { threadId: id }, search: { q } }) : navigate({ to: "/auth" })),
  });
  const ask = (q: string) => q.trim() && !m.isPending && m.mutate(context ? `${context}${q.trim()}` : q.trim());
  return (
    <div className="rounded-xl bg-surface p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <BrandMark className="size-6" />
        <div>
          <div className="text-sm font-semibold">问问体检官</div>
          <div className="text-xs text-muted-foreground">数字由系统计算，AI 只负责解释</div>
        </div>
      </div>
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(text);
            }
          }}
          placeholder="例如：金华留样时长不达标最多的 10 家食堂"
          className="min-h-24 resize-none border-border bg-card pr-12 shadow-none focus-visible:border-primary/60"
          aria-label="向 AI 提问"
        />
        <Button type="submit" size="icon-sm" className="absolute right-2.5 bottom-2.5 rounded-full" disabled={m.isPending} aria-label="发送">
          <ArrowUp className="size-4" />
        </Button>
      </form>
      <div className="mt-4 text-xs text-muted-foreground">试试这样问</div>
      <div className="mt-2 flex flex-col gap-1.5">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => ask(s)} className="rounded-lg bg-card px-3 py-2 text-left text-sm text-foreground/85 transition-colors hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
