/** 关系图模型（纯函数）：同一结构既写入仓库里的 Relate 单文件库，也在浏览器里载入 Relate 内存库。 */
import type { Light } from "./scoring";

export type NodeKind = "City" | "Canteen" | "Checkup" | "Metric" | "Dataset" | "Supplier" | "Rule";
export type GraphNode = { id: string; kind: NodeKind; label: string; labelEn?: string; light?: Light; value?: string; note?: string };
export type EdgeType = "IN_CITY" | "HAS_CHECKUP" | "MEASURES" | "FROM_TABLE" | "BUYS_FROM" | "USES" | "HAS_DATA";
export type GraphEdge = { from: string; to: string; type: EdgeType; value?: string };
export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

export const DATA_SOURCE = "浙江省公共数据开放平台";

export type CanteenGraphInput = {
  canteen: { license: string; name: string; region: string };
  month: string;
  light: Light;
  score: number;
  metrics: { key: string; label: string; table: string; value: string; light: Light }[];
  supplier?: { name: string; share: string } | null;
  peers: { license: string; name: string }[];
  rules: { key: string; title: string; tables: string[]; status: Light }[];
};

/** 一家食堂一个月的关系网络：城市、体检、指标→数据表、供应商（及共用该供应商的食堂）、对账规则→数据表 */
export function buildCanteenGraph(i: CanteenGraphInput): Graph {
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const add = (n: GraphNode) => { if (!nodes.has(n.id)) nodes.set(n.id, n); return n.id; };
  const ds = (table: string) => add({ id: `dataset:${table}`, kind: "Dataset", label: table, note: DATA_SOURCE });
  const canteen = add({ id: `canteen:${i.canteen.license}`, kind: "Canteen", label: i.canteen.name });
  edges.push({ from: canteen, to: add({ id: `city:${i.canteen.region}`, kind: "City", label: i.canteen.region }), type: "IN_CITY" });
  const checkup = add({ id: `checkup:${i.canteen.license}:${i.month}`, kind: "Checkup", label: i.month.slice(0, 7), light: i.light, value: String(i.score) });
  edges.push({ from: canteen, to: checkup, type: "HAS_CHECKUP" });
  for (const m of i.metrics) {
    const id = add({ id: `metric:${m.key}`, kind: "Metric", label: m.label, light: m.light, value: m.value });
    edges.push({ from: checkup, to: id, type: "MEASURES", value: m.value });
    edges.push({ from: id, to: ds(m.table), type: "FROM_TABLE" });
  }
  if (i.supplier) {
    const sup = add({ id: `supplier:${i.supplier.name}`, kind: "Supplier", label: i.supplier.name, value: i.supplier.share });
    edges.push({ from: canteen, to: sup, type: "BUYS_FROM", value: i.supplier.share });
    for (const p of i.peers) {
      if (p.license === i.canteen.license) continue;
      edges.push({ from: add({ id: `canteen:${p.license}`, kind: "Canteen", label: p.name }), to: sup, type: "BUYS_FROM" });
    }
  }
  for (const r of i.rules) {
    const id = add({ id: `rule:${r.key}`, kind: "Rule", label: r.title, light: r.status });
    for (const t of r.tables) edges.push({ from: id, to: ds(t), type: "USES" });
  }
  return { nodes: [...nodes.values()], edges };
}

export type Statement = { cypher: string; params: Record<string, unknown> };

/** 把图转成带参数的 Cypher 语句（标签和关系类型不能参数化，所以按种类分组，取值只来自固定枚举）。 */
export function graphStatements(g: Graph): Statement[] {
  const out: Statement[] = [];
  const kinds = [...new Set(g.nodes.map((n) => n.kind))];
  for (const k of kinds) {
    const rows = g.nodes.filter((n) => n.kind === k).map((n) => ({ id: n.id, label: n.label, light: n.light ?? null, value: n.value ?? null, note: n.note ?? null }));
    out.push({ cypher: `UNWIND $rows AS r CREATE (:${k} {id: r.id, label: r.label, light: r.light, value: r.value, note: r.note})`, params: { rows } });
  }
  const types = [...new Set(g.edges.map((e) => e.type))];
  for (const t of types) {
    const rows = g.edges.filter((e) => e.type === t).map((e) => ({ from: e.from, to: e.to, value: e.value ?? null }));
    out.push({ cypher: `UNWIND $rows AS r MATCH (a {id: r.from}), (b {id: r.to}) CREATE (a)-[:${t} {value: r.value}]->(b)`, params: { rows } });
  }
  return out;
}

const lit = (v: unknown): string =>
  v == null ? "null" : typeof v === "number" ? String(v) : `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/** 可提交到仓库、可人工审阅的 Cypher 种子脚本 */
export function graphToCypherScript(g: Graph): string {
  const lines = ["// MealSafe 关系图种子（由 scripts/export-graph.ts 生成，勿手改）", `// 数据来源：${DATA_SOURCE}；只含月度汇总，不含原始记录与个人信息`];
  for (const n of g.nodes) lines.push(`CREATE (:${n.kind} {id: ${lit(n.id)}, label: ${lit(n.label)}, light: ${lit(n.light)}, value: ${lit(n.value)}, note: ${lit(n.note)}});`);
  for (const e of g.edges) lines.push(`MATCH (a {id: ${lit(e.from)}}), (b {id: ${lit(e.to)}}) CREATE (a)-[:${e.type} {value: ${lit(e.value)}}]->(b);`);
  return lines.join("\n") + "\n";
}
