import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { getOverview } from "@/lib/data.functions";
import { pct } from "@/lib/scoring";
import { IssueTag, LightBadge, SampleBadge, monthLabel } from "@/components/checkup";
import { AskBox } from "@/components/ask-box";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type OverviewSearch = { month?: string; region?: string; page?: number };
const search = (s: Record<string, unknown>): OverviewSearch => {
  const out: OverviewSearch = {};
  if (typeof s["month"] === "string" && s["month"]) out.month = s["month"];
  if (typeof s["region"] === "string" && s["region"]) out.region = s["region"];
  const page = Math.floor(Number(s["page"] ?? 1));
  if (page > 1) out.page = page;
  return out;
};

const overviewQuery = (month: string, region: string, page: number) =>
  queryOptions({
    queryKey: ["overview", month, region, page],
    queryFn: () => getOverview({ data: { page: Math.max(1, page), ...(month ? { month } : {}), ...(region ? { region } : {}) } }),
  });

export const Route = createFileRoute("/")({
  validateSearch: search,
  loaderDeps: ({ search }) => ({ month: search.month ?? "", region: search.region ?? "", page: search.page ?? 1 }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(overviewQuery(deps.month, deps.region, deps.page)),
  head: () => ({
    meta: [
      { title: "总览 · 食堂体检官" },
      { name: "description", content: "浙江中小学校园食堂本月体检总览：风险食堂、留样达标、索票索证与温湿度预警。" },
      { property: "og:title", content: "总览 · 食堂体检官" },
      { property: "og:description", content: "浙江中小学校园食堂月度体检总览" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
  errorComponent: ({ error }: ErrorComponentProps) => <div className="p-10 text-center text-muted-foreground">总览加载失败：{error instanceof Error ? error.message : ""}</div>,
  notFoundComponent: () => <div className="p-10 text-center">未找到</div>,
});

function Overview() {
  const raw = Route.useSearch();
  const s = { month: raw.month ?? "", region: raw.region ?? "", page: raw.page ?? 1 };
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(overviewQuery(s.month, s.region, s.page));
  const { status, report } = data;
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <section className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">{status.hasSample && <SampleBadge />}<span className="chip">数据为历史记录，不是实时监控{report ? `，截止 ${report.cutoff}` : ""}</span></div>
          <h1 className="page-title">本月食堂体检总览</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            已接入 <b className="num text-foreground">{status.tableCount}</b> 张表，覆盖 {status.firstMonth ? `${monthLabel(status.firstMonth)} – ${monthLabel(status.lastMonth ?? status.firstMonth)}` : "暂无月份"}，共 <b className="num text-foreground">{status.canteenCount}</b> 家食堂。
          </p>
        </div>
        {report && (
          <div className="flex shrink-0 gap-2">
            <Select value={report.month} onValueChange={(v) => navigate({ search: (p) => ({ ...p, month: v, page: 1 }) })}>
              <SelectTrigger className="w-36" aria-label="月份"><SelectValue /></SelectTrigger>
              <SelectContent>{report.months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={s.region || "all"} onValueChange={(v) => navigate({ search: (p) => ({ ...p, region: v === "all" ? "" : v, page: 1 }) })}>
              <SelectTrigger className="w-32" aria-label="地区"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部地区</SelectItem>
                {report.regions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </section>

      <div className="mb-8 grid gap-3 md:grid-cols-2">
        <Link to="/board/parent" className="group flex items-center gap-4 rounded-xl bg-surface p-5 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"><div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 font-semibold">家长看板 <span className="text-xs font-normal text-primary">看得懂、用得上</span></div>
          <p className="mt-1 text-sm text-muted-foreground">吃了什么、留样多久、碗筷哪天消毒，每条都能看算式。</p></div><ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>
        <Link to="/board/regulator" className="group flex items-center gap-4 rounded-xl bg-surface p-5 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"><div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 font-semibold">监管看板 <span className="text-xs font-normal text-primary">钱、菜、人三方交叉校验</span></div>
          <p className="mt-1 text-sm text-muted-foreground">钱菜差值率、人均餐费偏离、批次可追溯率，给核查方向不给结论。</p></div><ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>
      </div>

      {!report ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground">还没有数据。</p>
          <Button asChild className="mt-4"><Link to="/data">去上传数据</Link></Button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
          <div className="min-w-0 space-y-6">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Stat label="本月风险食堂（红灯）" value={`${report.cards.redCount}`} sub={`共 ${report.cards.total} 家`} tone="red" />
              <Stat label="留样时长达标率" value={pct(report.cards.retentionOk)} sub="销样 − 留样 ≥ 设定小时" />
              <Stat label="索票索证覆盖率" value={pct(report.cards.invoiceCoverage)} sub="有进货记录的开餐日占比" />
              <Stat label="温湿度预警次数" value={`${report.cards.alerts}`} sub={`其中未见处置 ${report.cards.unhandled} 次`} {...(report.cards.unhandled > 0 ? { tone: "yellow" as const } : {})} />
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 pt-4 pb-3">
                <h2 className="section-title">风险排行 · {monthLabel(report.month)}</h2>
                <span className="text-xs text-muted-foreground">风险是线索，不是处罚结论</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-surface text-left text-xs text-foreground/70">
                    <tr><th className="px-5 py-2.5 font-medium">食堂</th><th className="px-4 py-2.5 font-medium whitespace-nowrap">地区</th><th className="px-4 py-2.5 text-right font-medium whitespace-nowrap">风险分</th><th className="px-4 py-2.5 font-medium">灯</th><th className="px-5 py-2.5 font-medium whitespace-nowrap">主要问题</th></tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.license} className="border-t border-border transition-colors hover:bg-surface/70">
                        <td className="px-5 py-3.5">
                          <Link to="/canteen/$license" params={{ license: r.license }} search={{ month: report.month }} className="font-semibold text-foreground hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring">{r.name}</Link>
                          <div className="num mt-0.5 text-[11px] text-muted-foreground/80">{r.license}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground">{r.region}</td>
                        <td className="num px-4 py-3.5 text-right text-lg font-semibold">{r.score}</td>
                        <td className="px-4 py-3.5"><LightBadge light={r.light} /></td>
                        <td className="px-5 py-3.5">{r.issues.length ? <div className="flex flex-wrap gap-1.5">{r.issues.map((i) => <IssueTag key={i}>{i}</IssueTag>)}</div> : <span className="text-muted-foreground">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-2 text-sm">
                <span className="num text-muted-foreground">第 {report.page} / {report.pageCount} 页</span>
                <Button variant="ghost" size="icon-sm" disabled={report.page <= 1} onClick={() => navigate({ search: (p) => ({ ...p, page: report.page - 1 }) })} aria-label="上一页"><ChevronLeft className="size-4" /></Button>
                <Button variant="ghost" size="icon-sm" disabled={report.page >= report.pageCount} onClick={() => navigate({ search: (p) => ({ ...p, page: report.page + 1 }) })} aria-label="下一页"><ChevronRight className="size-4" /></Button>
              </div>
            </div>
          </div>
          <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <AskBox suggestions={["金华留样时长不达标最多的 10 家食堂", "本月风险分最高的 5 家食堂", "现在接入了哪些数据？"]} />
          </aside>
        </div>
      )}
    </main>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "red" | "yellow" }) {
  return (
    <div className={tone === "red" ? "relative overflow-hidden rounded-xl bg-status-red-soft p-4 pl-5 sm:p-5 sm:pl-6" : "rounded-xl bg-surface p-4 sm:p-5"}>
      {tone === "red" && <span className="absolute inset-y-0 left-0 w-1 bg-status-red" aria-hidden="true" />}
      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground/70">
        {tone && <span className={tone === "red" ? "size-2 rounded-full bg-status-red" : "size-2 rounded-full bg-status-yellow"} />}
        {label}
      </div>
      <div className="num mt-2 text-[28px] leading-none font-semibold tracking-tight sm:text-[32px]">{value}</div>
      <div className="mt-2 text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}
