import type React from "react";
import type { Light } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { useLanguage } from "./language-provider";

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

const LIGHT: Record<Light, { label: string; en: string; dot: string; soft: string; text: string }> = {
  red: { label: "红灯", en: "Red", dot: "bg-status-red", soft: "bg-status-red-soft", text: "text-status-red" },
  yellow: { label: "黄灯", en: "Yellow", dot: "bg-status-yellow", soft: "bg-status-yellow-soft", text: "text-status-yellow" },
  green: { label: "绿灯", en: "Green", dot: "bg-status-green", soft: "bg-status-green-soft", text: "text-status-green" },
  gray: { label: "未见记录", en: "No record", dot: "bg-status-gray", soft: "bg-status-gray-soft", text: "text-status-gray" },
};

export function LightDot({ light, className }: { light: Light; className?: string }) {
  const { t } = useLanguage();
  return <span className={cn("inline-block size-2.5 shrink-0 rounded-full", LIGHT[light].dot, className)} aria-label={t(LIGHT[light].label, LIGHT[light].en)} />;
}

export function LightBadge({ light, className }: { light: Light; className?: string }) {
  const { t } = useLanguage();
  const l = LIGHT[light];
  return (
    <span className={cn("inline-flex h-6 min-w-[4.5rem] items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-foreground", l.soft, className)}>
      <LightDot light={light} />
      {t(l.label, l.en)}
    </span>
  );
}

export function Sparkline({ values, className }: { values: (number | null)[]; className?: string }) {
  const { t } = useLanguage();
  const nums = values.filter((v): v is number => v != null);
  const w = 72, h = 22;
  if (nums.length < 2) return <span className="text-xs text-muted-foreground">{t("数据不足", "Not enough data")}</span>;
  const min = Math.min(...nums), max = Math.max(...nums);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => (v == null ? null : [i * step, h - 3 - ((v - min) / span) * (h - 6)] as const));
  const d = pts.reduce((acc, p, i) => (p ? acc + `${acc && pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}` : acc), "");
  const last = [...pts].reverse().find((p) => p);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-[22px] w-[72px]", className)} aria-label={t("近 6 个月趋势", "6-month trend")}>
      <path d={d} fill="none" strokeWidth="1.5" className="stroke-primary" strokeLinejoin="round" />
      {last && <circle cx={last[0]} cy={last[1]} r="2.2" className="fill-primary" />}
    </svg>
  );
}

export function SampleBadge() {
  const { t } = useLanguage();
  return <span className="chip bg-accent font-medium text-accent-foreground">{t("示例数据", "Sample data")}</span>;
}

export const monthLabel = (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(5, 7))} 月`;
/** 界面用的指标英文名（服务器返回的中文原文不变） */
export const METRIC_EN: Record<string, string> = {
  retention_coverage: "Sample retention coverage", retention_ok_rate: "Retention time compliance", disinfection_rate: "Disinfection rate",
  alert_count: "Temp/humidity alerts", invoice_coverage: "Invoice coverage", trace_coverage: "Traceability coverage", supplier_concentration: "Supplier concentration",
};
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabelEn = (m: string) => `${EN_MONTHS[Number(m.slice(5, 7)) - 1] ?? m.slice(5, 7)} ${m.slice(0, 4)}`;
/** 随界面语言切换的月份文字 */
export function useMonthLabel() {
  const { language } = useLanguage();
  return language === "en" ? monthLabelEn : monthLabel;
}

export function IssueTag({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center whitespace-nowrap rounded-md bg-surface px-2 py-0.5 text-xs text-foreground/80">{children}</span>;
}
