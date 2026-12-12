import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Network, Search } from "lucide-react";
import { getCanteenGraph, getOverview, searchCanteens } from "@/lib/data.functions";
import { graphStatements, type GraphNode, type NodeKind } from "@/lib/graph";
import { useRelate } from "@/hooks/use-relate";
import { Input } from "@/components/ui/input";
import { LightBadge, SampleBadge } from "@/components/checkup";
import { useLanguage } from "@/components/language-provider";
import type { Light } from "@/lib/scoring";

export const Route = createFileRoute("/graph")({
  validateSearch: (s: Record<string, unknown>): { license?: string; month?: string } => ({
    ...(typeof s["license"] === "string" && s["license"] ? { license: s["license"] } : {}),
    ...(typeof s["month"] === "string" && s["month"] ? { month: s["month"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "关系图 · MealSafe" },
      { name: "description", content: "用 Relate 图数据库呈现食堂指标、数据表、供应商与对账规则之间的关系。" },
      { property: "og:title", content: "关系图 · MealSafe" },
      { property: "og:description", content: "食堂指标之间的关系网络" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GraphPage,
});

const COLS: { kind: NodeKind[]; zh: string; en: string }[] = [
  { kind: ["Rule"], zh: "对账规则", en: "Reconciliation rules" },
  { kind: ["Dataset"], zh: "数据表", en: "Datasets" },
  { kind: ["Metric"], zh: "体检指标", en: "Metrics" },
  { kind: ["Checkup", "Canteen", "City"], zh: "本食堂", en: "This canteen" },
  { kind: ["Supplier"], zh: "供应商与同供应商食堂", en: "Supplier & peers" },
];

const QUESTIONS = [
  { zh: "红灯/黄灯指标来自哪些数据表？", en: "Which datasets feed red/yellow metrics?", cypher: "MATCH (:Checkup)-[:MEASURES]->(m:Metric)-[:FROM_TABLE]->(d:Dataset)\nWHERE m.light IN $lights\nRETURN m.label AS metric, m.value AS value, m.light AS light, d.label AS dataset\nLIMIT 20", params: { lights: ["red", "yellow"] } },
  { zh: "哪些食堂共用同一主要供应商？", en: "Which canteens share the main supplier?", cypher: "MATCH (c:Canteen)-[:BUYS_FROM]->(s:Supplier)\nRETURN s.label AS supplier, count(c) AS canteens, collect(c.label) AS names\nLIMIT 10", params: {} },
  { zh: "一张数据表影响几个指标？", en: "How many metrics does each dataset affect?", cypher: "MATCH (m:Metric)-[:FROM_TABLE]->(d:Dataset)\nRETURN d.label AS dataset, count(m) AS metrics, collect(m.label) AS metric_names\nORDER BY metrics DESC\nLIMIT 10", params: {} },
  { zh: "三条对账规则各需要哪些数据？", en: "What data does each reconciliation rule need?", cypher: "MATCH (r:Rule)-[:USES]->(d:Dataset)\nRETURN r.label AS rule, r.light AS status, collect(d.label) AS datasets\nLIMIT 10", params: {} },
];

const stroke: Record<string, string> = { red: "var(--color-risk-red, #c2410c)", yellow: "var(--color-risk-yellow, #ca8a04)", green: "var(--color-risk-green, #15803d)" };

function GraphPage() {
  const { t } = useLanguage();
  const { license, month } = Route.useSearch();
  const navigate = useNavigate({ from: "/graph" });
  const overview = useServerFn(getOverview);
  const graphFn = useServerFn(getCanteenGraph);
  const { data: first } = useQuery({ queryKey: ["overview-first"], queryFn: () => overview({ data: { page: 1 } }), enabled: !license });
  const target = license ?? first?.report?.rows[0]?.license;
  const { data, isLoading } = useQuery({ queryKey: ["canteen-graph", target, month], queryFn: () => graphFn({ data: { license: target!, ...(month ? { month } : {}) } }), enabled: !!target });
  const statements = useMemo(() => (data ? graphStatements(data.graph) : null), [data]);
  const relate = useRelate(statements);
  const { data: drawn } = useQuery({
    queryKey: ["relate-draw", target, data?.month, relate.state],
    enabled: relate.state === "ready",
    queryFn: async () => ({
      nodes: (await relate.query("MATCH (n) RETURN n.id AS id, labels(n)[0] AS kind, n.label AS label, n.light AS light, n.value AS value, n.note AS note LIMIT 300")) as unknown as GraphNode[],
      edges: (await relate.query("MATCH (a)-[r]->(b) RETURN a.id AS from, b.id AS to, type(r) AS type LIMIT 600")) as unknown as { from: string; to: string; type: string }[],
    }),
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [qi, setQi] = useState(0);
  const question = QUESTIONS[qi] ?? QUESTIONS[0]!;
  const { data: answer, error: qErr } = useQuery({
    queryKey: ["relate-q", target, data?.month, qi, relate.state],
    enabled: relate.state === "ready",
    queryFn: () => relate.query(question.cypher, question.params),
  });

  const layout = useMemo(() => {
    if (!drawn) return null;
    const W = 1100, colW = W / COLS.length, rowH = 46;
    const pos = new Map<string, { x: number; y: number; n: GraphNode }>();
    let H = 0;
    COLS.forEach((c, ci) => {
      const me = `canteen:${target}`;
      const colOf = (n: GraphNode) => (n.kind === "Canteen" && n.id !== me ? 4 : COLS.findIndex((x) => x.kind.includes(n.kind)));
      const order = (n: GraphNode) => (n.kind === "Supplier" ? 0 : n.id === me ? 1 : n.kind === "Checkup" ? 0 : 2);
      const ns = drawn.nodes.filter((n) => colOf(n) === ci).sort((a, b) => order(a) - order(b));
      ns.forEach((n, i) => pos.set(n.id, { x: colW * ci + colW / 2, y: 70 + i * rowH, n }));
      H = Math.max(H, 70 + ns.length * rowH);
    });
    return { W, H: H + 20, colW, pos };
  }, [drawn, target]);

  const neighbours = useMemo(() => {
    if (!selected || !drawn) return new Set<string>();
    return new Set(drawn.edges.flatMap((e) => (e.from === selected ? [e.to] : e.to === selected ? [e.from] : [])).concat(selected));
  }, [selected, drawn]);
  const sel = selected ? layout?.pos.get(selected)?.n : undefined;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <p className="flex items-center gap-2 text-sm font-medium text-primary"><Network className="size-4" />{t("关系图 · 由 Relate 图数据库驱动", "Relationship graph · powered by Relate")}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{data ? data.canteen.name : t("食堂指标关系图", "Canteen metric relationships")}</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        {t("每条线都是一条关系：体检指标来自哪张数据表、对账规则需要哪些表、和谁共用同一个主要供应商。数值全部由系统计算，图只呈现关系；灰色表示该数据未接入。",
          "Each line is a relationship: which dataset a metric comes from, what data each rule needs, and who shares the main supplier. All numbers are computed by the system; gray means the data is not connected.")}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <CanteenPicker onPick={(l) => { setSelected(null); void navigate({ search: { license: l } }); }} />
        {data && (
          <select aria-label={t("月份", "Month")} className="h-10 rounded-lg border border-input bg-card px-3 text-sm" value={data.month}
            onChange={(e) => void navigate({ search: { license: data.canteen.license, month: e.target.value } })}>
            {data.months.map((m) => <option key={m} value={m}>{m.slice(0, 7)}</option>)}
          </select>
        )}
        {data?.sample && <SampleBadge />}
        {data && <span className="text-xs text-muted-foreground">{t("数据截止", "Data as of")} {data.cutoff} · {t("来源：浙江省公共数据开放平台", "Source: Zhejiang Public Data Open Platform")}</span>}
      </div>

      {(isLoading || (data && relate.state === "loading")) && <p className="mt-8 text-sm text-muted-foreground">{t("正在载入关系图…", "Loading graph…")}</p>}
      {relate.state === "error" && <p className="mt-8 text-sm text-destructive">{t("关系图引擎没有启动，请刷新重试。", "The graph engine did not start. Please refresh.")}</p>}
      {target && !isLoading && data === null && <p className="mt-8 text-sm text-muted-foreground">{t("该食堂在这个月未见记录（未见记录不等于未执行）。", "No records for this canteen this month (no record ≠ not done).")}</p>}

      {layout && drawn && (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="overflow-x-auto rounded-2xl bg-card p-2 shadow-card">
            <svg viewBox={`0 0 ${layout.W} ${layout.H}`} className="w-full min-w-[640px]" role="img" aria-label={t("关系图", "Relationship graph")}>
              {COLS.map((c, i) => <text key={c.en} x={layout.colW * i + layout.colW / 2} y={30} textAnchor="middle" className="fill-muted-foreground text-[13px] font-medium">{t(c.zh, c.en)}</text>)}
              {drawn.edges.map((e, i) => {
                const a = layout.pos.get(e.from), b = layout.pos.get(e.to);
                if (!a || !b) return null;
                const on = !selected || (neighbours.has(e.from) && neighbours.has(e.to) && (e.from === selected || e.to === selected));
                const mx = (a.x + b.x) / 2;
                return <path key={i} d={`M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`} fill="none" stroke="var(--color-primary)" strokeOpacity={on ? 0.35 : 0.06} strokeWidth={on && selected ? 2 : 1.2} />;
              })}
              {[...layout.pos.values()].map(({ x, y, n }) => {
                const w = layout.colW - 24, dim = selected && !neighbours.has(n.id);
                const isMe = n.id === `canteen:${data?.canteen.license}`;
                return (
                  <g key={n.id} transform={`translate(${x - w / 2},${y - 17})`} opacity={dim ? 0.3 : 1} className="cursor-pointer" onClick={() => setSelected(selected === n.id ? null : n.id)}
                    role="button" tabIndex={0} aria-label={n.label} onKeyDown={(ev) => { if (ev.key === "Enter") setSelected(selected === n.id ? null : n.id); }}>
                    <rect width={w} height={34} rx={10} fill={isMe ? "var(--color-accent)" : "var(--color-surface, #fff)"} stroke={n.light && n.light !== "gray" ? stroke[n.light] : "var(--color-border)"} strokeWidth={n.light && n.light !== "gray" ? 1.6 : 1} strokeDasharray={n.light === "gray" ? "4 3" : undefined} />
                    <text x={12} y={21} className={`text-[12px] ${n.light === "gray" ? "fill-muted-foreground" : "fill-foreground"}`}>
                      {(n.kind === "Checkup" ? `${t("体检", "Checkup")} ${n.label}` : n.label).slice(0, 15)}
                      {n.value && n.kind !== "Supplier" && <tspan className="num fill-muted-foreground"> · {n.kind === "Checkup" ? `${t("风险分", "risk")} ${n.value}` : n.value}</tspan>}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <aside className="space-y-4">
            <section className="rounded-2xl bg-card p-4 shadow-card">
              <h2 className="text-sm font-semibold">{t("节点详情", "Node details")}</h2>
              {sel ? (
                <dl className="mt-2 space-y-1 text-sm">
                  <div className="font-medium">{sel.label}</div>
                  <div className="text-muted-foreground">{kindLabel(sel.kind, t)}</div>
                  {sel.light && <LightBadge light={sel.light as Light} />}
                  {sel.value && <div className="num">{t("数值", "Value")}：{sel.value}</div>}
                  {sel.note && <div className="text-xs text-muted-foreground">{t("出处", "Source")}：{sel.note}</div>}
                  {sel.id.startsWith("canteen:") && <Link to="/canteen/$license" params={{ license: sel.id.slice(8) }} className="text-primary underline-offset-4 hover:underline">{t("打开体检档案", "Open checkup record")}</Link>}
                </dl>
              ) : <p className="mt-2 text-sm text-muted-foreground">{t("点击图中任一节点，高亮与它直接相连的关系。", "Click any node to highlight its direct relationships.")}</p>}
            </section>
            <section className="rounded-2xl bg-card p-4 shadow-card">
              <h2 className="text-sm font-semibold">{t("用 Cypher 问这张图", "Ask the graph in Cypher")}</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUESTIONS.map((q, i) => (
                  <button key={q.en} type="button" onClick={() => setQi(i)} aria-pressed={qi === i}
                    className={`rounded-full px-3 py-1 text-xs ${qi === i ? "bg-accent text-primary" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{t(q.zh, q.en)}</button>
                ))}
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-muted p-2 text-[11px] leading-relaxed">{question.cypher}</pre>
              {qErr && <p className="mt-2 text-xs text-destructive">{String(qErr)}</p>}
              <ul className="mt-2 space-y-1.5 text-xs">
                {(answer ?? []).map((r, i) => <li key={i} className="rounded-md bg-surface px-2 py-1.5">{Object.entries(r).map(([k, v]) => <div key={k}><span className="text-muted-foreground">{k}: </span>{Array.isArray(v) ? v.join("、") : (k === "light" || k === "status") && typeof v === "string" ? lightText(v, t) : String(v ?? "—")}</div>)}</li>)}
                {answer && answer.length === 0 && <li className="text-muted-foreground">{t("没有结果", "No results")}</li>}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}

function lightText(v: string, t: (a: string, b: string) => string) {
  const m: Record<string, [string, string]> = { red: ["红灯", "Red"], yellow: ["黄灯", "Yellow"], green: ["绿灯", "Green"], gray: ["未接入", "Not connected"] };
  const x = m[v];
  return x ? t(x[0], x[1]) : v;
}

function kindLabel(k: string, t: (a: string, b: string) => string) {
  const m: Record<string, [string, string]> = { City: ["城市", "City"], Canteen: ["食堂", "Canteen"], Checkup: ["月度体检", "Monthly checkup"], Metric: ["体检指标", "Metric"], Dataset: ["数据表", "Dataset"], Supplier: ["供应商", "Supplier"], Rule: ["对账规则", "Rule"] };
  const v = m[k];
  return v ? t(v[0], v[1]) : k;
}

function CanteenPicker({ onPick }: { onPick: (license: string) => void }) {
  const { t } = useLanguage();
  const [q, setQ] = useState("");
  const search = useServerFn(searchCanteens);
  const { data } = useQuery({ queryKey: ["search", q], queryFn: () => search({ data: { q } }), enabled: q.trim().length > 0 });
  return (
    <div className="relative w-full sm:w-80">
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("换一家食堂：名称或许可证号", "Another canteen: name or licence")} className="h-10 pl-9" aria-label={t("搜索食堂", "Search canteen")} />
      {q.trim() && (data ?? []).length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl bg-card shadow-card">
          {(data ?? []).map((c) => <li key={c.license}><button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { setQ(""); onPick(c.license); }}>{c.name}<span className="ml-2 text-xs text-muted-foreground">{c.region}</span></button></li>)}
        </ul>
      )}
    </div>
  );
}
