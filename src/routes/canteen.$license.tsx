import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { FileDown, MessageCircle, Users } from "lucide-react";
import { getProfile } from "@/lib/data.functions";
import { METRICS, fmtMetric, type MetricResult } from "@/lib/scoring";
import { BrandMark, LightBadge, LightDot, SampleBadge, Sparkline, monthLabel } from "@/components/checkup";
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
        { title: `${title} · 食堂体检官` },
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
  errorComponent: ({ error }: ErrorComponentProps) => <div className="p-10 text-center text-muted-foreground">档案加载失败：{error instanceof Error ? error.message : ""}</div>,
  notFoundComponent: NotFoundProfile,
});

function NotFoundProfile() {
  const { license } = Route.useParams();
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">该月份未见 {license} 的记录</h1>
      <p className="mt-2 text-sm text-muted-foreground">「未见记录」不等于「未执行」，可能是该月数据尚未接入。</p>
      <Button asChild className="mt-6"><Link to="/canteen">重新查找</Link></Button>
    </main>
  );
}

function Profile() {
  const { license } = Route.useParams();
  const raw = Route.useSearch();
  const s = { month: raw.month ?? "", parent: raw.parent ?? false };
  const navigate = Route.useNavigate();
  const { data: p } = useSuspenseQuery(profileQuery(license, s.month));
  const verdict =
    p.light === "red" ? "本月有指标触及红线，需要关注并建议复核。" : p.light === "yellow" ? "本月整体平稳，个别指标低于同地区水平，建议关注。" : p.light === "green" ? (p.results.some((r) => r.light === "gray") ? "已接入的指标本月表现良好；部分数据表尚未接入，未纳入评分。" : "本月各项记录完整，表现良好。") : "本月记录较少，暂无法判断。";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Select value={p.month} onValueChange={(v) => navigate({ search: (x) => ({ ...x, month: v }) })}>
          <SelectTrigger className="w-36" aria-label="月份"><SelectValue /></SelectTrigger>
          <SelectContent>{p.months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button variant={s.parent ? "default" : "outline"} size="sm" onClick={() => navigate({ search: (x) => ({ ...x, parent: !x.parent }) })}>
            <Users className="size-4" />{s.parent ? "返回专业版" : "家长模式"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><FileDown className="size-4" />导出 PDF</Button>
          <Button variant="outline" size="sm" asChild><a href="#ask"><MessageCircle className="size-4" />问 AI</a></Button>
        </div>
      </div>

      <article className="print-card overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        <header className="border-b border-border bg-secondary/60 px-6 py-6 sm:px-8">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <BrandMark className="size-5" />食堂体检官 · 月度体检报告 {p.sample && <SampleBadge />}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">{p.canteen.name}</h1>
              <p className="num mt-1 text-sm text-muted-foreground">{p.canteen.license} · {p.canteen.region} · {monthLabel(p.month)}</p>
            </div>
            {!s.parent && (
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">风险分</div>
                  <div className="num text-4xl font-semibold">{p.score}</div>
                </div>
                <LightBadge light={p.light} className="px-3 py-1 text-sm" />
              </div>
            )}
          </div>
          {!s.parent && <p className="mt-4 text-sm font-medium">{verdict}</p>}
          <p className="mt-2 text-xs text-muted-foreground">
            {p.review.reviewed ? `人工复核结论：${p.review.conclusion ?? "已核"}` : p.light === "red" || p.light === "yellow" ? "以上为系统线索，正在等待人工复核，不是处罚结论。" : "系统自动体检结果，未经人工复核。"}
            {" "}数据来源：浙江省公共数据开放平台，截止 {p.cutoff}。
          </p>
          {!p.review.reviewed && <p className="mt-2 hidden text-center text-lg font-semibold tracking-widest text-status-red print:block">草稿 · 未经人工复核，不作正式报告使用</p>}
        </header>

        {s.parent ? (
          <section className="space-y-4 px-6 py-8 text-base leading-relaxed sm:px-8">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><LightDot light={p.light} className="size-3" />这个月食堂怎么样？</h2>
            {p.light === "red" && !p.review.reviewed && <p className="rounded-lg bg-status-yellow-soft px-4 py-2 text-sm">有几项记录需要关注，<b>正在人工核实</b>，核实前不代表食堂有问题。</p>}
            <ul className="space-y-3">{p.parent.map((t) => <li key={t} className="rounded-lg bg-muted/60 px-4 py-3">{t}</li>)}</ul>
            <details className="rounded-lg border border-border px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium">点开看原始记录和算式</summary>
              <ul className="mt-3 space-y-2 text-muted-foreground">
                {p.results.map((r) => { const d = METRICS.find((m) => m.key === r.key)!; return <li key={r.key}>{d.label}：{r.light === "gray" ? (r.reason ?? "未见记录") : fmtMetric(d, r.value)} · 来源：{d.table}</li>; })}
                {p.recon.map((r) => <li key={r.key}>{r.title}：{r.status === "gray" ? r.display : r.display}（{r.formula}）</li>)}
                <li>用到的记录：{p.notes.used.map((u) => `${u.table} ${u.records} 条`).join("；") || "无"}</li>
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">不展示任何个人信息；晨检、健康证只给汇总。</p>
            </details>
            <p className="text-xs text-muted-foreground">这些信息来自学校上报的历史记录，截止 {p.cutoff}。没看到记录不代表没做。</p>
          </section>
        ) : (
          <div className="space-y-8 px-6 py-6 sm:px-8">
            <MetricBlock title="过程证据" results={p.results.filter((r) => METRICS.find((m) => m.key === r.key)?.group === "process")} extra={`温湿度预警平均持续 ${p.alertAvg == null ? "—" : Math.round(p.alertAvg) + " 分钟"}，未见处置 ${p.alertUnhandled} 次`} />
            <MetricBlock title="供应与溯源" results={p.results.filter((r) => METRICS.find((m) => m.key === r.key)?.group === "supply")} extra={p.topSupplier ? `第一大供货主体：${p.topSupplier}` : undefined} />
            <ReconBlock rules={p.recon} />

            <section>
              <h2 className="mb-3 font-semibold">需要关注</h2>
              {p.attention.length === 0 ? (
                <p className="rounded-lg bg-status-green-soft px-4 py-3 text-sm">本月没有需要特别关注的指标。</p>
              ) : (
                <ol className="space-y-3">
                  {p.attention.map((a, i) => (
                    <li key={a.key} className="print-card rounded-lg border border-border p-4">
                      <div className="flex items-start gap-3">
                        <span className="num mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{i + 1}</span>
                        <div className="min-w-0 space-y-1.5 text-sm">
                          <p className="flex items-start gap-2 font-medium"><LightDot light={a.light} className="mt-1.5" />发现：{a.finding}</p>
                          <p className="text-muted-foreground">{a.cause}</p>
                          <p>{a.advice}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {p.checks.count > 0 && <p className="mt-3 text-xs text-muted-foreground">验证参考：本月 AI 抓拍 / 食安抽考 / 监督抽检 {p.checks.count} 次，其中发现问题 {p.checks.failed} 次。</p>}
            </section>

            <section className="rounded-lg bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
              <h2 className="mb-2 text-sm font-semibold text-foreground">数据说明</h2>
              <p>用到的表：{p.notes.used.map((u) => `${u.table}（${u.records} 条）`).join("；") || "无"}</p>
              <p>缺少的数据：{p.notes.missing.length ? p.notes.missing.join("、") : "无"}</p>
              <p>当月开餐日 {p.notes.openDays} 天，{p.notes.openDaysSource}。数据截止 {p.cutoff}，为历史记录，不是实时监控。</p>
              <p>风险是线索不是处罚结论；「未见记录」不等于「未执行」。</p>
            </section>
          </div>
        )}
      </article>

      <div id="ask" className="no-print mt-8 max-w-xl">
        <AskBox context={`关于 ${p.canteen.name}（${p.canteen.license}）${monthLabel(p.month)}：`} suggestions={["这家食堂这个月为什么是这个灯？", "近 6 个月留样时长达标率怎么变化？", "和同地区相比怎么样？"]} />
      </div>
    </main>
  );
}

function MetricBlock({ title, results, extra }: { title: string; results: MetricResult[]; extra?: string | undefined }) {
  return (
    <section>
      <h2 className="mb-3 font-semibold">{title}</h2>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
            <tr><th className="px-4 py-2 font-medium">指标</th><th className="px-3 py-2 text-right font-medium">本月</th><th className="px-3 py-2 text-right font-medium">同地区中位数</th><th className="px-3 py-2 font-medium">灯</th><th className="px-4 py-2 font-medium">近 6 个月</th></tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const def = METRICS.find((m) => m.key === r.key)!;
              return (
                <tr key={r.key} className="border-t border-border">
                  <td className="px-4 py-3">{def.label}{r.reason && <div className="text-xs text-muted-foreground">{r.reason}</div>}</td>
                  <td className="num px-3 py-3 text-right text-base font-semibold">{fmtMetric(def, r.value)}</td>
                  <td className="num px-3 py-3 text-right text-muted-foreground">{fmtMetric(def, r.regionMedian)}</td>
                  <td className="px-3 py-3"><LightBadge light={r.light} /></td>
                  <td className="px-4 py-3"><Sparkline values={r.trend.map((t) => t.value)} /></td>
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
