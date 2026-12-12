/**
 * 把 Lovable Cloud 里的月度汇总导出成 Relate 单文件图库 graph/mealsafe.rl（以及可审阅的 graph/mealsafe.cypher）。
 * 只用汇总表 monthly_metrics + canteens，不含原始记录和个人信息。
 * 运行：bun scripts/export-graph.ts   （需要 PG* 环境变量和 relate CLI）
 */
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { METRICS, METRIC_SOURCE } from "../src/lib/scoring";
import { DATA_SOURCE, graphToCypherScript, type Graph, type GraphNode, type GraphEdge } from "../src/lib/graph";

const psql = (sql: string) => {
  const r = spawnSync("psql", ["-At", "-F", "\t", "-c", sql], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim().split("\n").filter(Boolean).map((l) => l.split("\t"));
};

const month = psql("select month from monthly_metrics where license in (select license from canteens where not is_sample) group by month order by count(*) desc, month desc limit 1")[0]?.[0]
  ?? psql("select max(month) from monthly_metrics")[0]?.[0];
if (!month) throw new Error("monthly_metrics is empty");
const srcCols = [...new Set(Object.values(METRIC_SOURCE).flat())];
const rows = psql(`select m.license, c.name, c.region, coalesce(m.top_supplier,''), coalesce(m.top_supplier_share::text,''), ${srcCols.map((c) => `m.${String(c)}`).join(", ")}
  from monthly_metrics m join canteens c using (license) where m.month = '${month}' order by m.license`);

const nodes = new Map<string, GraphNode>();
const edges: GraphEdge[] = [];
const add = (n: GraphNode) => { if (!nodes.has(n.id)) nodes.set(n.id, n); return n.id; };
const tableOfCol = new Map<string, string>();
for (const m of METRICS) for (const c of METRIC_SOURCE[m.key]) tableOfCol.set(String(c), m.table);
for (const m of METRICS) {
  edges.push({ from: add({ id: `metric:${m.key}`, kind: "Metric", label: m.label }), to: add({ id: `dataset:${m.table}`, kind: "Dataset", label: m.table, note: DATA_SOURCE }), type: "FROM_TABLE" });
}
const RULES = [
  { key: "money", title: "钱菜一致", tables: ["校园食堂索票索证记录（金额）", "资金流水"] },
  { key: "spend", title: "支出与供餐一致", tables: ["伙食费收支", "校区用餐人数", "泔水"] },
  { key: "batch", title: "批次不断链", tables: ["进货报备", "合格证挂标", "浙农码承诺证"] },
];
for (const r of RULES) for (const t of r.tables) edges.push({ from: add({ id: `rule:${r.key}`, kind: "Rule", label: r.title }), to: add({ id: `dataset:${t}`, kind: "Dataset", label: t, note: DATA_SOURCE }), type: "USES" });
for (const r of rows) {
  const [license, name, region, sup, share, ...counts] = r as string[];
  const c = add({ id: `canteen:${license}`, kind: "Canteen", label: name ?? license! });
  edges.push({ from: c, to: add({ id: `city:${region}`, kind: "City", label: region ?? "" }), type: "IN_CITY" });
  if (sup) edges.push({ from: c, to: add({ id: `supplier:${sup}`, kind: "Supplier", label: sup }), type: "BUYS_FROM", value: share ? `${(Number(share) * 100).toFixed(1)}%` : "" });
  const perTable = new Map<string, number>();
  srcCols.forEach((col, i) => { const t = tableOfCol.get(String(col)); if (t) perTable.set(t, Math.max(perTable.get(t) ?? 0, Number(counts[i] ?? 0))); });
  for (const [t, n] of perTable) if (n > 0) edges.push({ from: c, to: `dataset:${t}`, type: "HAS_DATA", value: `${month.slice(0, 7)}:${n}` });
}
const graph: Graph = { nodes: [...nodes.values()], edges };
const script = graphToCypherScript(graph);
writeFileSync("graph/mealsafe.cypher", script);
if (existsSync("graph/mealsafe.rl")) rmSync("graph/mealsafe.rl", { recursive: true });
const tx = script; // 每次重建新文件；失败则删除半成品
const load = spawnSync("relate", ["query", "--database", "graph/mealsafe.rl"], { input: tx, encoding: "utf8", maxBuffer: 1 << 28 });
if (load.status !== 0) { rmSync("graph/mealsafe.rl", { force: true }); throw new Error(load.stderr || load.stdout); }
const check = spawnSync("relate", ["--database", "graph/mealsafe.rl", "--read-only", "--mode", "envelope", "MATCH (n) WITH count(n) AS nodes MATCH ()-[r]->() RETURN nodes, count(r) AS rels"], { encoding: "utf8" });
console.log(`month ${month}: expected ${graph.nodes.length} nodes / ${graph.edges.length} rels →`, check.stdout.trim());
