import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight, MessageCircle, ShieldCheck, Users, X } from "lucide-react";
import { useState } from "react";
import { AskBox } from "./ask-box";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

const BOARDS = [
  { to: "/board/parent", label: "家长看板", icon: Users, subtitle: "看得懂、用得上", description: "吃了什么、留样多久、碗筷哪天消毒，每条都能看算式。" },
  { to: "/board/regulator", label: "监管看板", icon: ShieldCheck, subtitle: "钱、菜、人三方交叉校验", description: "钱菜差值率、人均餐费偏离、批次可追溯率，给核查方向不给结论。" },
] as const;

export function BoardSidebar() {
  return (
    <aside className="no-print sticky top-14 h-[calc(100dvh-3.5rem)] overflow-y-auto border-r border-border bg-card/60 px-2 py-6 md:px-4">
      <p className="mb-4 hidden px-3 text-xs font-medium tracking-wide text-muted-foreground md:block">看板入口</p>
      <nav aria-label="看板导航" className="space-y-3">
        {BOARDS.map(({ to, label, icon: Icon, subtitle, description }) => (
          <Link key={to} to={to}
            className="group flex flex-col items-center gap-2 rounded-2xl px-1 py-4 text-muted-foreground hover:bg-surface hover:text-primary focus-visible:outline-2 focus-visible:outline-ring md:items-start md:px-3"
            activeProps={{ className: "bg-accent text-primary" }}>
            <div className="flex flex-col items-center gap-2 md:flex-row md:gap-2.5">
              <Icon className="size-5 shrink-0" />
              <span className="whitespace-nowrap text-[11px] font-semibold md:text-sm">{label}</span>
            </div>
            <span className="hidden text-xs font-medium md:block">{subtitle}</span>
            <span className="hidden text-xs leading-relaxed text-muted-foreground md:block">{description}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}

export function FloatingAssistant() {
  const [open, setOpen] = useState(false);
  const pathname = useLocation({ select: (location) => location.pathname });
  // The full conversation already has its own composer.
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return null;
  return (
    <div className="no-print fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 sm:right-6 sm:bottom-6">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={open ? "关闭 AI 对话" : "打开 AI 对话"} title="AI 对话"
            className="flex size-14 flex-col items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-reduce:transform-none sm:size-16">
            {open ? <X className="size-6" /> : <><MessageCircle className="size-6" /><span className="mt-0.5 text-[10px] font-medium">AI 对话</span></>}
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" align="end" sideOffset={12} className="no-print max-h-[calc(100dvh-8rem)] w-[min(360px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border-0 bg-card p-2 shadow-card">
          <AskBox suggestions={["金华留样时长不达标最多的 10 家食堂", "本月风险分最高的 5 家食堂", "现在接入了哪些数据？"]} />
          <Link to="/chat" onClick={() => setOpen(false)} className="mt-1 flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium text-primary hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            进入 AI 对话 · 查看历史会话<ArrowRight className="size-4" />
          </Link>
        </PopoverContent>
      </Popover>
    </div>
  );
}