import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getOverview } from "@/lib/data.functions";
import { pct } from "@/lib/scoring";
import { IssueTag, LightBadge, SampleBadge, useMonthLabel } from "@/components/checkup";
import { useLanguage } from "@/components/language-provider";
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
      { title: "总览 · MealSafe" },
      { name: "description", content: "浙江中小学校园食堂本月体检总览：风险食堂、留样达标、索票索证与温湿度预警。" },
      { property: "og:title", content: "总览 · MealSafe" },
      { property: "og:description", content: "浙江中小学校园食堂月度体检总览" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
  errorComponent: ({ error }: ErrorComponentProps) => <LoadError message={error instanceof Error ? error.message : ""} />,
  notFoundComponent: () => <NotFoundMsg />,
});

function LoadError({ message }: { message: string }) {
  const { t } = useLanguage();
  return <div className="p-10 text-center text-muted-foreground">{t("总览加载失败：", "Overview failed to load: ")}{message}</div>;
}

function NotFoundMsg() {
  const { t } = useLanguage();
  return <div className="p-10 text-center">{t("未找到", "Not found")}</div>;
}

function Overview() {
  const { t } = useLanguage();
  const monthLabel = useMonthLabel();
  const raw = Route.useSearch();
  const s = { month: raw.month ?? "", region: raw.region ?? "", page: raw.page ?? 1 };
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(overviewQuery(s.month, s.region, s.page));
  const { status, report } = data;
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <section className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">{status.hasSample && <SampleBadge />}<span className="chip">{t("数据为历史记录，不是实时监控", "Historical data, not live monitoring")}{report ? t(`，截止 ${report.cutoff}`, ` · as of ${report.cutoff}`) : ""}</span></div>
          <h1 className="page-title">{t("本月食堂体检总览", "Monthly canteen checkup overview")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t("已接入 ", "")}<b className="num text-foreground">{status.tableCount}</b>{t(" 张表，覆盖 ", " datasets connected, covering ")}{status.firstMonth ? `${monthLabel(status.firstMonth)} – ${monthLabel(status.lastMonth ?? status.firstMonth)}` : t("暂无月份", "no months yet")}{t("，共 ", ", ")}<b className="num text-foreground">{status.canteenCount}</b>{t(" 家食堂。", " canteens.")}
          </p>
        </div>
        {report && (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Select value={report.month} onValueChange={(v) => navigate({ search: (p) => ({ ...p, month: v, page: 1 }) })}>
              <SelectTrigger className="w-36" aria-label={t("月份", "Month")}><SelectValue /></SelectTrigger>
              <SelectContent>{report.months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={s.region || "all"} onValueChange={(v) => navigate({ search: (p) => ({ ...p, region: v === "all" ? "" : v, page: 1 }) })}>
              <SelectTrigger className="w-32" aria-label={t("地区", "Region")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("全部地区", "All regions")}</SelectItem>
                {report.regions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </section>

      {!report ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground">{t("还没有数据。", "No data yet.")}</p>
          <Button asChild className="mt-4"><Link to="/data">{t("去上传数据", "Upload data")}</Link></Button>
        </div>
      ) : (
        <div className="grid gap-6">
          <div className="min-w-0 space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label={t("本月风险食堂（红灯）", "Risk canteens this month (red)")} value={`${report.cards.redCount}`} sub={t(`共 ${report.cards.total} 家`, `of ${report.cards.total}`)} tone="red" />
              <Stat label={t("留样时长达标率", "Sample retention compliance")} value={pct(report.cards.retentionOk)} sub={t("销样 − 留样 ≥ 设定小时", "Disposal − retention ≥ required hours")} />
              <Stat label={t("索票索证覆盖率", "Invoice coverage")} value={pct(report.cards.invoiceCoverage)} sub={t("有进货记录的开餐日占比", "Share of meal days with purchase records")} />
              <Stat label={t("温湿度预警次数", "Temperature/humidity alerts")} value={`${report.cards.alerts}`} sub={t(`其中未见处置 ${report.cards.unhandled} 次`, `${report.cards.unhandled} with no handling record`)} {...(report.cards.unhandled > 0 ? { tone: "yellow" as const } : {})} />
            </div>

            <div className="overflow-hidden rounded-xl bg-card shadow-card">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 pt-4 pb-3">
                <h2 className="section-title">{t("风险排行", "Risk ranking")} · {monthLabel(report.month)}</h2>
                <span className="text-xs text-muted-foreground">{t("风险是线索，不是处罚结论", "Risks are leads, not penalties")}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-surface text-left text-xs text-foreground/70">
                    <tr><th className="px-5 py-2.5 font-medium">{t("食堂", "Canteen")}</th><th className="px-4 py-2.5 font-medium whitespace-nowrap">{t("地区", "Region")}</th><th className="px-4 py-2.5 text-right font-medium whitespace-nowrap">{t("风险分", "Risk score")}</th><th className="px-4 py-2.5 font-medium">{t("灯", "Light")}</th><th className="px-5 py-2.5 font-medium whitespace-nowrap">{t("主要问题", "Main issues")}</th></tr>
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
                <span className="num text-muted-foreground">{t(`第 ${report.page} / ${report.pageCount} 页`, `Page ${report.page} / ${report.pageCount}`)}</span>
                <Button variant="ghost" size="icon-sm" disabled={report.page <= 1} onClick={() => navigate({ search: (p) => ({ ...p, page: report.page - 1 }) })} aria-label={t("上一页", "Previous page")}><ChevronLeft className="size-4" /></Button>
                <Button variant="ghost" size="icon-sm" disabled={report.page >= report.pageCount} onClick={() => navigate({ search: (p) => ({ ...p, page: report.page + 1 }) })} aria-label={t("下一页", "Next page")}><ChevronRight className="size-4" /></Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "red" | "yellow" }) {
  return (
    <div className={tone === "red" ? "relative overflow-hidden rounded-xl bg-status-red-soft shadow-card p-4 pl-5 sm:p-5 sm:pl-6" : "rounded-xl bg-card shadow-card p-4 sm:p-5"}>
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
