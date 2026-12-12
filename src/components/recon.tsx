import type { RuleResult, RuleStatus } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { useLanguage } from "./language-provider";

const TONE: Record<RuleStatus, { label: string; en: string; cls: string }> = {
  flag: { label: "需要复核", en: "Needs review", cls: "bg-status-yellow-soft text-foreground" },
  ok: { label: "对得上", en: "Matches", cls: "bg-status-green-soft text-foreground" },
  gray: { label: "未接入", en: "Not connected", cls: "bg-status-gray-soft text-muted-foreground" },
};

export function RuleBadge({ status, display }: { status: RuleStatus; display?: string }) {
  const { t: tr } = useLanguage();
  const t = TONE[status];
  const label = tr(t.label, t.en);
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium", t.cls)}>{status === "gray" ? (display ?? label) : label}</span>;
}

export function ReconBlock({ rules }: { rules: RuleResult[] }) {
  const { t } = useLanguage();
  return (
    <section>
      <h2 className="mb-1 font-semibold">{t("对账面与溯源链", "Reconciliation & traceability")}</h2>
      <p className="mb-3 text-xs text-muted-foreground">{t("三条交叉校验规则只给线索、不给结论；异常判定交人工。灰色表示数据尚未接入，不计入风险分。", "Three cross-check rules give leads, not conclusions; people decide. Gray means the data is not connected and does not count toward the risk score.")}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {rules.map((r) => (
          <div key={r.key} className="print-card rounded-lg border border-border p-4 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 font-medium">{r.title}</div>
              <RuleBadge status={r.status} display={r.display} />
            </div>
            {r.status !== "gray" && <div className="num mt-2 text-2xl font-semibold">{r.display}</div>}
            <p className="mt-2 text-muted-foreground">{r.finding}</p>
            {r.status === "flag" && <p className="mt-2">{t("核查方向：", "What to check: ")}{r.who}——{r.what}</p>}
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="cursor-pointer select-none">{t("算式与数据来源", "Formula & data sources")}</summary>
              <p className="mt-1">{r.formula}</p>
              <p className="mt-1">{t("用到：", "Uses: ")}{r.tables.join("、")}</p>
            </details>
          </div>
        ))}
      </div>
    </section>
  );
}
