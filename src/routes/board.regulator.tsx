import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getRegulatorBoard, getReviewFlags, setReviewFlag } from "@/lib/data.functions";
import { pct } from "@/lib/scoring";
import { useRoles } from "@/hooks/use-roles";
import { SampleBadge, useMonthLabel } from "@/components/checkup";
import { useLanguage } from "@/components/language-provider";
import { RuleBadge } from "@/components/recon";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const boardQuery = (month: string) => queryOptions({ queryKey: ["regulator", month], queryFn: () => getRegulatorBoard({ data: month ? { month } : {} }) });
import { StatusMessage } from "@/components/status-message";

export const Route = createFileRoute("/board/regulator")({
  validateSearch: (s: Record<string, unknown>): { month?: string } => (typeof s["month"] === "string" && s["month"] ? { month: s["month"] } : {}),
  loaderDeps: ({ search }) => ({ month: search.month ?? "" }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(boardQuery(deps.month)),
  head: () => ({
    meta: [
      { title: "监管看板 · MealSafe" },
      { name: "description", content: "钱菜差值率、异常线索分布、批次可追溯率、人均餐费偏离：给核查方向，不给处理意见。" },
      { property: "og:title", content: "监管看板 · MealSafe" },
      { property: "og:description", content: "三条对账规则的监管视图" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RegulatorBoard,
  errorComponent: () => <StatusMessage zh="监管看板加载失败" en="Oversight dashboard failed to load" />,
  notFoundComponent: () => <StatusMessage zh="未找到" en="Not found" />,
});


const RULE_NAME = { money: ["钱菜不一致", "Payment/food mismatch"], spend: ["人均餐费 / 泔水偏离", "Meal cost / food waste deviation"], batch: ["批次断链或重复", "Broken or duplicate batches"] } as const;
const CONCLUSION_EN: Record<string, string> = { 属实线索: "Valid lead", 数据问题: "Data issue", 已排除: "Ruled out", 已核: "Reviewed" };

function RegulatorBoard() {
  const { t: tr, language } = useLanguage();
  const monthLabel = useMonthLabel();
  const cl = (c: string) => (language === "en" ? (CONCLUSION_EN[c] ?? c) : c);
  const { month = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(boardQuery(month));
  const qc = useQueryClient();
  const save = useServerFn(setReviewFlag);
  const m = useMutation({
    mutationFn: (v: { license: string; month: string; reviewed: boolean; conclusion?: "属实线索" | "数据问题" | "已排除" }) => save({ data: v }),
    onSuccess: () => { toast.success(tr("已保存人工复核结论", "Review conclusion saved")); void qc.invalidateQueries({ queryKey: ["regulator"] }); },
    onError: (e) => toast.error(e instanceof Error && e.message.includes("审阅员") ? e.message : tr("保存失败：请先用审阅员账号登录", "Save failed: please sign in with a reviewer account")),
  });
  const { roles } = useRoles();
  const flagsFn = useServerFn(getReviewFlags);
  const reportMonth = data.report?.month ?? "";
  const flagsQ = useQuery({ queryKey: ["regulator", "flags", reportMonth], queryFn: () => flagsFn({ data: { month: reportMonth } }), enabled: !!roles?.reviewer && !!reportMonth });
  const flagMap = new Map((flagsQ.data ?? []).map((f) => [f.license, f]));
  const r = data.report ? { ...data.report, rows: data.report.rows.map((row) => { const f = flagMap.get(row.license); return f ? { ...row, note: f.note, conclusion: f.conclusion, reviewer: f.reviewer } : row; }) } : null;
  if (!r || !data.report) return <main className="p-10 text-center text-muted-foreground">{tr("还没有数据。", "No data yet.")}</main>;
  const t = data.thresholds;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <p className="text-sm font-medium text-primary">{tr("监管看板 · 大众也听得懂的指标", "Oversight · metrics anyone can follow")}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{tr("哪几家最该先看", "Which canteens to check first")} · {monthLabel(r.month)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tr(`按钱菜差值率排序，未复核的线索显示「待人工复核」，审阅员登录后选择复核结论，已复核的移到末尾。数据截止 ${r.cutoff}。`, `Sorted by payment gap rate. Unreviewed leads await human review; reviewers sign in to record a conclusion, and reviewed rows move to the end. Data as of ${r.cutoff}.`)}{data.status.hasSample && <SampleBadge />}</p>
        </div>
        <Select value={r.month} onValueChange={(v) => navigate({ search: { month: v } })}>
          <SelectTrigger className="w-36" aria-label={tr("月份", "Month")}><SelectValue /></SelectTrigger>
          <SelectContent>{r.months.map((x) => <SelectItem key={x} value={x}>{monthLabel(x)}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {r.dist.map((d) => (
          <div key={d.key} className="rounded-xl bg-card shadow-card p-4">
            <div className="text-xs text-muted-foreground">{tr(RULE_NAME[d.key][0], RULE_NAME[d.key][1])}</div>
            {data.cover[d.key] ? <div className="num mt-1 text-2xl font-semibold">{d.flagged}<span className="text-sm font-normal text-muted-foreground"> / {d.judged}{tr(" 家", "")}</span></div> : <div className="mt-1 text-lg text-muted-foreground">{tr("未接入", "Not connected")}</div>}
          </div>
        ))}
        <div className="rounded-xl bg-card shadow-card p-4">
          <div className="text-xs text-muted-foreground">{tr("批次可追溯率", "Batch traceability")}</div>
          <div className="num mt-1 text-2xl font-semibold">{data.cover.batch ? pct(r.traceRate) : tr("未接入", "Not connected")}</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{tr(`阈值公开可复算：差值率 > ${pct(t.gapRate)}；人均餐费 / 泔水跳出该食堂近 12 个月 ${Math.round(t.perCapitaQuartile * 100)}%–${Math.round((1 - t.perCapitaQuartile) * 100)}% 分位。均为建议初值，待按各地实际分布校准（可在设置页调整）。`, `Public, reproducible thresholds: gap rate > ${pct(t.gapRate)}; meal cost / food waste outside this canteen's 12-month ${Math.round(t.perCapitaQuartile * 100)}%–${Math.round((1 - t.perCapitaQuartile) * 100)}% range. Suggested starting values, to be calibrated (adjustable in Settings).`)}</p>

      <div className="mt-6 overflow-x-auto rounded-xl bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr><th className="px-4 py-2 font-medium">{tr("食堂", "Canteen")}</th><th className="px-3 py-2 text-right font-medium">{tr("差值率", "Gap rate")}</th><th className="px-3 py-2 font-medium">{tr("三条规则", "Three rules")}</th><th className="px-3 py-2 font-medium">{tr("谁该核、核什么", "Who checks what")}</th><th className="px-4 py-2 font-medium">{tr("人工修正", "Human review")}</th></tr>
          </thead>
          <tbody>
            {r.rows.slice(0, 50).map((row) => {
              const flagged = row.rules.filter((x) => x.status === "flag");
              return (
                <tr key={row.license} className={`border-t border-border align-top ${row.reviewed ? "opacity-60" : ""}`}>
                  <td className="px-4 py-3">
                    <Link to="/canteen/$license" params={{ license: row.license }} search={{ month: r.month }} className="font-medium hover:text-primary hover:underline">{row.name}</Link>
                    <div className="text-xs text-muted-foreground">{row.region}</div>
                  </td>
                  <td className="num px-3 py-3 text-right font-semibold">{row.gapRate == null ? "—" : pct(row.gapRate)}</td>
                  <td className="px-3 py-3"><div className="flex flex-wrap gap-1">{row.rules.map((x) => <span key={x.key} title={x.finding} className="inline-flex items-center gap-1 text-xs">{x.title}<RuleBadge status={x.status} display={x.display} /></span>)}</div></td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{flagged.length ? flagged.map((x) => <p key={x.key}>{x.who}：{x.what}</p>) : "—"}</td>
                  <td className="px-4 py-3">
                    {row.reviewed ? (
                      <div className="space-y-1 text-xs"><div className="font-medium">{cl(row.conclusion ?? "已核")}</div>{row.reviewer && <div className="text-muted-foreground">{row.reviewer}</div>}<Button size="sm" variant="secondary" disabled={m.isPending} onClick={() => m.mutate({ license: row.license, month: r.month, reviewed: false })}>{tr("撤销", "Undo")}</Button></div>
                    ) : (
                      <div className="flex flex-col gap-1">{(["属实线索", "数据问题", "已排除"] as const).map((c) => <Button key={c} size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ license: row.license, month: r.month, reviewed: true, conclusion: c })}>{cl(c)}</Button>)}</div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{tr("只给核查方向，不给处理意见；风险是线索不是处罚结论。", "We point to what to check, not what to do; risks are leads, not penalties.")}</p>
    </main>
  );
}
