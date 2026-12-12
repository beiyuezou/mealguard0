import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { FileDown, MessageCircle, Users } from "lucide-react";
import { getProfile } from "@/lib/data.functions";
import { METRICS, fmtMetric, type MetricResult } from "@/lib/scoring";
import { BrandMark, LightBadge, LightDot, METRIC_EN, SampleBadge, Sparkline, monthLabel, useMonthLabel } from "@/components/checkup";
import { useLanguage } from "@/components/language-provider";
import { AskBox } from "@/components/ask-box";
import { ReconBlock } from "@/components/recon";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type ProfileSearch = { month?: string; parent?: boolean };
const search = (s: Record<string, unknown>): ProfileSearch => {
  const out: ProfileSearch = {};
  if (typeof s["month"] === "string" && s["month"]) out.month = s["month"];
  if (s["parent"] === true || s["parent"] === "true") out.parent = true;
  return out;
};

const profileQuery = (license: string, month: string) =>
  queryOptions({
    queryKey: ["profile", license, month],
    queryFn: async () => {
      const r = await getProfile({ data: { license, ...(month ? { month } : {}) } });
      if (!r.found) throw notFound();
      return r;
    },
  });

export const Route = createFileRoute("/canteen/$license")({
  validateSearch: search,
  loaderDeps: ({ search }) => ({ month: search.month ?? "" }),
  loader: ({ context, params, deps }) => context.queryClient.ensureQueryData(profileQuery(params.license, deps.month)),
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.canteen.name} ${monthLabel(loaderData.month)}体检档案` : "食堂体检档案";
    return {
      meta: [
        { title: `${title} · MealSafe` },
        { name: "description", content: "校园食堂月度体检档案：过程证据、供应与溯源、需要关注事项。" },
        { property: "og:title", content: title },
        { property: "og:description", content: "校园食堂月度体检档案" },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: Profile,
  errorComponent: ({ error }: ErrorComponentProps) => <ProfileError message={error instanceof Error ? error.message : ""} />,
  notFoundComponent: NotFoundProfile,
});

function ProfileError({ message }: { message: string }) {
  const { t } = useLanguage();
  return <div className="p-10 text-center text-muted-foreground">{t("档案加载失败：", "Record failed to load: ")}{message}</div>;
}

function NotFoundProfile() {
  const { t } = useLanguage();
  const { license } = Route.useParams();
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">{t(`该月份未见 ${license} 的记录`, `No records for ${license} in this month`)}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("「未见记录」不等于「未执行」，可能是该月数据尚未接入。", "No record does not mean not done; the data for this month may not be connected yet.")}</p>
      <Button asChild className="mt-6"><Link to="/canteen">{t("重新查找", "Search again")}</Link></Button>
    </main>
  );
}

function Profile() {
  const { t, language } = useLanguage();
  const monthLabel = useMonthLabel();
  const ml = (key: string, label: string) => (language === "en" ? (METRIC_EN[key] ?? label) : label);
  const { license } = Route.useParams();
  const raw = Route.useSearch();
  const s = { month: raw.month ?? "", parent: raw.parent ?? false };
  const navigate = Route.useNavigate();
  const { data: p } = useSuspenseQuery(profileQuery(license, s.month));
  const verdict =
    p.light === "red" ? t("本月有指标触及红线，需要关注并建议复核。", "Some metrics crossed a red line this month; worth attention and a review.") : p.light === "yellow" ? t("本月整体平稳，个别指标低于同地区水平，建议关注。", "Mostly steady this month; a few metrics are below the regional level.") : p.light === "green" ? (p.results.some((r) => r.light === "gray") ? t("已接入的指标本月表现良好；部分数据表尚未接入，未纳入评分。", "Connected metrics look good; some datasets are not connected and are not scored.") : t("本月各项记录完整，表现良好。", "Records are complete and look good this month.")) : t("本月记录较少，暂无法判断。", "Too few records this month to judge.");

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Select value={p.month} onValueChange={(v) => navigate({ search: (x) => ({ ...x, month: v }) })}>
          <SelectTrigger className="w-36" aria-label={t("月份", "Month")}><SelectValue /></SelectTrigger>
          <SelectContent>{p.months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button variant={s.parent ? "default" : "outline"} size="sm" onClick={() => navigate({ search: (x) => ({ ...x, parent: !x.parent }) })}>
            <Users className="size-4" />{s.parent ? t("返回专业版", "Back to full view") : t("家长模式", "Parent mode")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><FileDown className="size-4" />{t("导出 PDF", "Export PDF")}</Button>
          <Button variant="outline" size="sm" asChild><a href="#ask"><MessageCircle className="size-4" />{t("问 AI", "Ask AI")}</a></Button>
        </div>
      </div>

      <article className="print-card overflow-hidden rounded-2xl bg-card shadow-card">
        <header className="border-b border-border bg-secondary/60 px-6 py-6 sm:px-8">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <BrandMark className="size-5" />MealSafe · {t("月度体检报告", "Monthly checkup report")} {p.sample && <SampleBadge />}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">{p.canteen.name}</h1>
              <p className="num mt-1 text-sm text-muted-foreground">{p.canteen.license} · {p.canteen.region} · {monthLabel(p.month)}</p>
            </div>
            {!s.parent && (
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">{t("风险分", "Risk score")}</div>
                  <div className="num text-4xl font-semibold">{p.score}</div>
                </div>
                <LightBadge light={p.light} className="px-3 py-1 text-sm" />
              </div>
            )}
          </div>
          {!s.parent && <p className="mt-4 text-sm font-medium">{verdict}</p>}
          <p className="mt-2 text-xs text-muted-foreground">
            {p.review.reviewed ? t(`人工复核结论：${p.review.conclusion ?? "已核"}`, `Human review: ${p.review.conclusion ?? "reviewed"}`) : p.light === "red" || p.light === "yellow" ? t("以上为系统线索，正在等待人工复核，不是处罚结论。", "These are system leads awaiting human review, not penalties.") : t("系统自动体检结果，未经人工复核。", "Automatic system result, not yet reviewed by a person.")}
            {" "}{t(`数据来源：浙江省公共数据开放平台，截止 ${p.cutoff}。`, `Source: Zhejiang Public Data Open Platform, as of ${p.cutoff}.`)}
          </p>
          {!p.review.reviewed && <p className="mt-2 hidden text-center text-lg font-semibold tracking-widest text-status-red print:block">{t("草稿 · 未经人工复核，不作正式报告使用", "Draft · not human-reviewed, not an official report")}</p>}
        </header>

        {s.parent ? (
          <section className="space-y-4 px-6 py-8 text-base leading-relaxed sm:px-8">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><LightDot light={p.light} className="size-3" />{t("这个月食堂怎么样？", "How was the canteen this month?")}</h2>
            {p.light === "red" && !p.review.reviewed && <p className="rounded-lg bg-status-yellow-soft px-4 py-2 text-sm">{t("有几项记录需要关注，", "A few records need attention and ")}<b>{t("正在人工核实", "are being checked by a person")}</b>{t("，核实前不代表食堂有问题。", "; until then this does not mean the canteen has a problem.")}</p>}
            <ul className="space-y-3">{p.parent.map((line) => <li key={line} className="rounded-lg bg-muted/60 px-4 py-3">{line}</li>)}</ul>
            <details className="rounded-lg border border-border px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium">{t("点开看原始记录和算式", "Show records and formulas")}</summary>
              <ul className="mt-3 space-y-2 text-muted-foreground">
                {p.results.map((r) => { const d = METRICS.find((m) => m.key === r.key)!; return <li key={r.key}>{ml(d.key, d.label)}：{r.light === "gray" ? (r.reason ?? t("未见记录", "No record")) : fmtMetric(d, r.value)} · {t("来源：", "Source: ")}{d.table}</li>; })}
                {p.recon.map((r) => <li key={r.key}>{r.title}：{r.status === "gray" ? r.display : r.display}（{r.formula}）</li>)}
                <li>{t("用到的记录：", "Records used: ")}{p.notes.used.map((u) => `${u.table} ${u.records}`).join("；") || t("无", "none")}</li>
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">{t("不展示任何个人信息；晨检、健康证只给汇总。", "No personal information is shown; health checks are summaries only.")}</p>
            </details>
            <p className="text-xs text-muted-foreground">{t(`这些信息来自学校上报的历史记录，截止 ${p.cutoff}。没看到记录不代表没做。`, `This comes from historical school records up to ${p.cutoff}. No record does not mean it was not done.`)}</p>
          </section>
        ) : (
          <div className="space-y-8 px-6 py-6 sm:px-8">
            <MetricBlock title={t("过程证据", "Process evidence")} results={p.results.filter((r) => METRICS.find((m) => m.key === r.key)?.group === "process")} extra={t(`温湿度预警平均持续 ${p.alertAvg == null ? "—" : Math.round(p.alertAvg) + " 分钟"}，未见处置 ${p.alertUnhandled} 次`, `Alerts lasted ${p.alertAvg == null ? "—" : Math.round(p.alertAvg) + " min"} on average; ${p.alertUnhandled} with no handling record`)} />
            <MetricBlock title={t("供应与溯源", "Supply & traceability")} results={p.results.filter((r) => METRICS.find((m) => m.key === r.key)?.group === "supply")} extra={p.topSupplier ? `${t("第一大供货主体：", "Main supplier: ")}${p.topSupplier}` : undefined} />
            <ReconBlock rules={p.recon} />

            <section>
              <h2 className="mb-3 font-semibold">{t("需要关注", "Needs attention")}</h2>
              {p.attention.length === 0 ? (
                <p className="rounded-lg bg-status-green-soft px-4 py-3 text-sm">{t("本月没有需要特别关注的指标。", "No metrics need special attention this month.")}</p>
              ) : (
                <ol className="space-y-3">
                  {p.attention.map((a, i) => (
                    <li key={a.key} className="print-card rounded-lg border border-border p-4">
                      <div className="flex items-start gap-3">
                        <span className="num mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{i + 1}</span>
                        <div className="min-w-0 space-y-1.5 text-sm">
                          <p className="flex items-start gap-2 font-medium"><LightDot light={a.light} className="mt-1.5" />{t("发现：", "Finding: ")}{a.finding}</p>
                          <p className="text-muted-foreground">{a.cause}</p>
                          <p>{a.advice}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {p.checks.count > 0 && <p className="mt-3 text-xs text-muted-foreground">{t(`验证参考：本月 AI 抓拍 / 食安抽考 / 监督抽检 ${p.checks.count} 次，其中发现问题 ${p.checks.failed} 次。`, `For reference: ${p.checks.count} AI captures / quizzes / inspections this month, ${p.checks.failed} with issues.`)}</p>}
            </section>

            <section className="rounded-lg bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
              <h2 className="mb-2 text-sm font-semibold text-foreground">{t("数据说明", "About the data")}</h2>
              <p>{t("用到的表：", "Datasets used: ")}{p.notes.used.map((u) => `${u.table}（${u.records}）`).join("；") || t("无", "none")}</p>
              <p>{t("缺少的数据：", "Missing data: ")}{p.notes.missing.length ? p.notes.missing.join("、") : t("无", "none")}</p>
              <p>{t(`当月开餐日 ${p.notes.openDays} 天，`, `${p.notes.openDays} meal days this month (`)}{p.notes.openDaysSource}{t(`。数据截止 ${p.cutoff}，为历史记录，不是实时监控。`, `). Data as of ${p.cutoff}; historical, not live monitoring.`)}</p>
              <p>{t("风险是线索不是处罚结论；「未见记录」不等于「未执行」。", "Risks are leads, not penalties; no record does not mean not done.")}</p>
            </section>
          </div>
        )}
      </article>

      <div id="ask" className="no-print mt-8 max-w-xl">
        <AskBox context={`关于 ${p.canteen.name}（${p.canteen.license}）${monthLabel(p.month)}：`} suggestions={[t("这家食堂这个月为什么是这个灯？", "Why does this canteen have this light this month?"), t("近 6 个月留样时长达标率怎么变化？", "How has retention compliance changed over 6 months?"), t("和同地区相比怎么样？", "How does it compare with the region?")]} />
      </div>
    </main>
  );
}

function MetricBlock({ title, results, extra }: { title: string; results: MetricResult[]; extra?: string | undefined }) {
  const { t, language } = useLanguage();
  return (
    <section>
      <h2 className="mb-3 font-semibold">{title}</h2>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr><th className="px-4 py-2 font-medium">{t("指标", "Metric")}</th><th className="px-3 py-2 text-right font-medium">{t("本月", "This month")}</th><th className="px-3 py-2 text-right font-medium">{t("同地区中位数", "Regional median")}</th><th className="px-3 py-2 font-medium">{t("灯", "Light")}</th><th className="px-4 py-2 font-medium">{t("近 6 个月", "Last 6 months")}</th></tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const def = METRICS.find((m) => m.key === r.key)!;
              return (
                <tr key={r.key} className="border-t border-border">
                  <td className="px-4 py-3">{language === "en" ? (METRIC_EN[def.key] ?? def.label) : def.label}{r.reason && <div className="text-xs text-muted-foreground">{r.reason}</div>}</td>
                  <td className="num px-3 py-3 text-right text-base font-semibold">{fmtMetric(def, r.value)}</td>
                  <td className="num px-3 py-3 text-right text-muted-foreground">{fmtMetric(def, r.regionMedian)}</td>
                  <td className="px-3 py-3"><LightBadge light={r.light} /></td>
                  <td className="px-4 py-3"><Sparkline values={r.trend.map((x) => x.value)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {extra && <p className="mt-2 text-xs text-muted-foreground">{extra}</p>}
    </section>
  );
}
