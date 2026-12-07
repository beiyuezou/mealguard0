import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getRegulatorBoard, getReviewFlags, setReviewFlag } from "@/lib/data.functions";
import { pct } from "@/lib/scoring";
import { useRoles } from "@/hooks/use-roles";
import { SampleBadge, monthLabel } from "@/components/checkup";
import { RuleBadge } from "@/components/recon";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const boardQuery = (month: string) => queryOptions({ queryKey: ["regulator", month], queryFn: () => getRegulatorBoard({ data: month ? { month } : {} }) });

export const Route = createFileRoute("/board/regulator")({
  validateSearch: (s: Record<string, unknown>): { month?: string } => (typeof s["month"] === "string" && s["month"] ? { month: s["month"] } : {}),
  loaderDeps: ({ search }) => ({ month: search.month ?? "" }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(boardQuery(deps.month)),
  head: () => ({
    meta: [
      { title: "监管看板 · 食堂体检官" },
      { name: "description", content: "钱菜差值率、异常线索分布、批次可追溯率、人均餐费偏离：给核查方向，不给处理意见。" },
      { property: "og:title", content: "监管看板 · 食堂体检官" },
      { property: "og:description", content: "三条对账规则的监管视图" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RegulatorBoard,
  errorComponent: () => <div className="p-10 text-center text-muted-foreground">监管看板加载失败</div>,
  notFoundComponent: () => <div className="p-10 text-center">未找到</div>,
});

const RULE_NAME = { money: "钱菜不一致", spend: "人均餐费 / 泔水偏离", batch: "批次断链或重复" } as const;

function RegulatorBoard() {
  const { month = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(boardQuery(month));
  const qc = useQueryClient();
  const save = useServerFn(setReviewFlag);
  const m = useMutation({
    mutationFn: (v: { license: string; month: string; reviewed: boolean; conclusion?: "属实线索" | "数据问题" | "已排除" }) => save({ data: v }),
    onSuccess: () => { toast.success("已保存人工复核结论"); void qc.invalidateQueries({ queryKey: ["regulator"] }); },
    onError: (e) => toast.error(e instanceof Error && e.message.includes("审阅员") ? e.message : "保存失败：请先用审阅员账号登录"),
  });
  const { roles } = useRoles();
  const flagsFn = useServerFn(getReviewFlags);
  const reportMonth = data.report?.month ?? "";
  const flagsQ = useQuery({ queryKey: ["regulator", "flags", reportMonth], queryFn: () => flagsFn({ data: { month: reportMonth } }), enabled: !!roles?.reviewer && !!reportMonth });
  const flagMap = new Map((flagsQ.data ?? []).map((f) => [f.license, f]));
  const r = data.report ? { ...data.report, rows: data.report.rows.map((row) => { const f = flagMap.get(row.license); return f ? { ...row, note: f.note, conclusion: f.conclusion, reviewer: f.reviewer } : row; }) } : null;
  if (!r || !data.report) return <main className="p-10 text-center text-muted-foreground">还没有数据。</main>;
  const t = data.thresholds;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <p className="text-sm font-medium text-primary">监管看板 · 大众也听得懂的指标</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">哪几家最该先看 · {monthLabel(r.month)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">按钱菜差值率排序，未复核的线索显示「待人工复核」，审阅员登录后选择复核结论，已复核的移到末尾。数据截止 {r.cutoff}。{data.status.hasSample && <SampleBadge />}</p>
        </div>
        <Select value={r.month} onValueChange={(v) => navigate({ search: { month: v } })}>
          <SelectTrigger className="w-36" aria-label="月份"><SelectValue /></SelectTrigger>
          <SelectContent>{r.months.map((x) => <SelectItem key={x} value={x}>{monthLabel(x)}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {r.dist.map((d) => (
          <div key={d.key} className="rounded-xl border border-border bg-card p-4 shadow-soft">
            <div className="text-xs text-muted-foreground">{RULE_NAME[d.key]}</div>
            {data.cover[d.key] ? <div className="num mt-1 text-2xl font-semibold">{d.flagged}<span className="text-sm font-normal text-muted-foreground"> / {d.judged} 家</span></div> : <div className="mt-1 text-lg text-muted-foreground">未接入</div>}
          </div>
        ))}
        <div className="rounded-xl border border-border bg-card p-4 shadow-soft">
          <div className="text-xs text-muted-foreground">批次可追溯率</div>
          <div className="num mt-1 text-2xl font-semibold">{data.cover.batch ? pct(r.traceRate) : "未接入"}</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">阈值公开可复算：差值率 &gt; {pct(t.gapRate)}；人均餐费 / 泔水跳出该食堂近 12 个月 {Math.round(t.perCapitaQuartile * 100)}%–{Math.round((1 - t.perCapitaQuartile) * 100)}% 分位。均为建议初值，待按各地实际分布校准（可在设置页调整）。</p>

      <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr><th className="px-4 py-2 font-medium">食堂</th><th className="px-3 py-2 text-right font-medium">差值率</th><th className="px-3 py-2 font-medium">三条规则</th><th className="px-3 py-2 font-medium">谁该核、核什么</th><th className="px-4 py-2 font-medium">人工修正</th></tr>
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
                      <div className="space-y-1 text-xs"><div className="font-medium">{row.conclusion ?? "已核"}</div>{row.reviewer && <div className="text-muted-foreground">{row.reviewer}</div>}<Button size="sm" variant="secondary" disabled={m.isPending} onClick={() => m.mutate({ license: row.license, month: r.month, reviewed: false })}>撤销</Button></div>
                    ) : (
                      <div className="flex flex-col gap-1">{(["属实线索", "数据问题", "已排除"] as const).map((c) => <Button key={c} size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ license: row.license, month: r.month, reviewed: true, conclusion: c })}>{c}</Button>)}</div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">只给核查方向，不给处理意见；风险是线索不是处罚结论。</p>
    </main>
  );
}
