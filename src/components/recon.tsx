import type { RuleResult, RuleStatus } from "@/lib/scoring";
import { cn } from "@/lib/utils";

const TONE: Record<RuleStatus, { label: string; cls: string }> = {
  flag: { label: "需要复核", cls: "bg-status-yellow-soft text-foreground" },
  ok: { label: "对得上", cls: "bg-status-green-soft text-foreground" },
  gray: { label: "未接入", cls: "bg-status-gray-soft text-muted-foreground" },
};

export function RuleBadge({ status, display }: { status: RuleStatus; display?: string }) {
  const t = TONE[status];
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium", t.cls)}>{status === "gray" ? (display ?? t.label) : t.label}</span>;
}

export function ReconBlock({ rules }: { rules: RuleResult[] }) {
  return (
    <section>
      <h2 className="mb-1 font-semibold">对账面与溯源链</h2>
      <p className="mb-3 text-xs text-muted-foreground">三条交叉校验规则只给线索、不给结论；异常判定交人工。灰色表示数据尚未接入，不计入风险分。</p>
      <div className="grid gap-3 md:grid-cols-3">
        {rules.map((r) => (
          <div key={r.key} className="print-card rounded-lg border border-border p-4 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 font-medium">{r.title}</div>
              <RuleBadge status={r.status} display={r.display} />
            </div>
            {r.status !== "gray" && <div className="num mt-2 text-2xl font-semibold">{r.display}</div>}
            <p className="mt-2 text-muted-foreground">{r.finding}</p>
            {r.status === "flag" && <p className="mt-2">核查方向：{r.who}——{r.what}</p>}
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer select-none">算式与数据来源</summary>
              <p className="mt-1">{r.formula}</p>
              <p className="mt-1">用到：{r.tables.join("、")}</p>
            </details>
          </div>
        ))}
      </div>
    </section>
  );
}
