import type React from "react";
import type { Light } from "@/lib/scoring";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M7 15h18a9 9 0 0 1-18 0Z" className="fill-primary-foreground" />
      <path d="M11.5 15.5 14.5 18.5 20.5 12.5" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary" />
      <path d="M12 6.5c0 1.5 1.5 1.5 1.5 3M18 6.5c0 1.5 1.5 1.5 1.5 3" fill="none" strokeWidth="1.6" strokeLinecap="round" className="stroke-primary-foreground" />
    </svg>
  );
}

const LIGHT: Record<Light, { label: string; dot: string; soft: string; text: string }> = {
  red: { label: "红灯", dot: "bg-status-red", soft: "bg-status-red-soft", text: "text-status-red" },
  yellow: { label: "黄灯", dot: "bg-status-yellow", soft: "bg-status-yellow-soft", text: "text-status-yellow" },
  green: { label: "绿灯", dot: "bg-status-green", soft: "bg-status-green-soft", text: "text-status-green" },
  gray: { label: "未见记录", dot: "bg-status-gray", soft: "bg-status-gray-soft", text: "text-status-gray" },
};

export function LightDot({ light, className }: { light: Light; className?: string }) {
  return <span className={cn("inline-block size-2.5 shrink-0 rounded-full", LIGHT[light].dot, className)} aria-label={LIGHT[light].label} />;
}

export function LightBadge({ light, className }: { light: Light; className?: string }) {
  const l = LIGHT[light];
  return (
    <span className={cn("inline-flex h-6 min-w-[4.5rem] items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-foreground", l.soft, className)}>
      <LightDot light={light} />
      {l.label}
    </span>
  );
}

export function Sparkline({ values, className }: { values: (number | null)[]; className?: string }) {
  const nums = values.filter((v): v is number => v != null);
  const w = 72, h = 22;
  if (nums.length < 2) return <span className="text-xs text-muted-foreground">数据不足</span>;
  const min = Math.min(...nums), max = Math.max(...nums);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => (v == null ? null : [i * step, h - 3 - ((v - min) / span) * (h - 6)] as const));
  const d = pts.reduce((acc, p, i) => (p ? acc + `${acc && pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}` : acc), "");
  const last = [...pts].reverse().find((p) => p);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-[22px] w-[72px]", className)} aria-label="近 6 个月趋势">
      <path d={d} fill="none" strokeWidth="1.5" className="stroke-primary" strokeLinejoin="round" />
      {last && <circle cx={last[0]} cy={last[1]} r="2.2" className="fill-primary" />}
    </svg>
  );
}

export function SampleBadge() {
  return <span className="chip bg-accent font-medium text-accent-foreground">示例数据</span>;
}

export const monthLabel = (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(5, 7))} 月`;

export function IssueTag({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center whitespace-nowrap rounded-md bg-surface px-2 py-0.5 text-xs text-foreground/80">{children}</span>;
}
