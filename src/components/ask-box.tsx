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
    <div className="rounded-xl border border-border bg-card p-4 shadow-soft">
      <div className="mb-3 flex items-center gap-2">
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
          className="min-h-20 resize-none pr-12"
          aria-label="向 AI 提问"
        />
        <Button type="submit" size="icon-sm" className="absolute right-2 bottom-2" disabled={m.isPending} aria-label="发送">
          <ArrowUp className="size-4" />
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-border bg-secondary px-3 py-1 text-left text-xs text-secondary-foreground hover:border-primary/40 hover:bg-accent">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
