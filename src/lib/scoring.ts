// 体检口径：纯函数，服务端与测试共用。所有数字都在这里算，AI 只解释。
export type Light = "red" | "yellow" | "green" | "gray";

export type Thresholds = {
  retentionHours: number;
  redCoverage: number;
  quartile: number;
  declineMonths: number;
  minDrop: number;
  redPoints: number;
  yellowPoints: number;
  cap: number;
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  retentionHours: 48,
  redCoverage: 0.5,
  quartile: 0.25,
  declineMonths: 2,
  minDrop: 0.03,
  redPoints: 20,
  yellowPoints: 8,
  cap: 100,
};

export type MetricRow = {
  license: string;
  month: string; // YYYY-MM-01
  open_days: number;
  retention_records: number;
  retention_days: number;
  retention_ok: number;
  retention_timed: number;
  disinfection_days: number;
  disinfection_records: number;
  alert_count: number;
  alert_avg_min: number | null;
  alert_unhandled: number;
  invoice_records: number;
  invoice_days: number;
  invoice_products: number;
  traced_products: number;
  trace_records: number;
  top_supplier: string | null;
  top_supplier_share: number | null;
  menu_records: number;
  check_count: number;
  check_failed: number;
};

export type MetricKey =
  | "retention_coverage"
  | "retention_ok_rate"
  | "disinfection_rate"
  | "invoice_coverage"
  | "trace_coverage"
  | "supplier_concentration"
  | "alert_count";

export type MetricDef = {
  key: MetricKey;
  label: string;
  group: "process" | "supply";
  kind: "rate" | "count";
  higherIsBetter: boolean;
  coverage: boolean; // 覆盖率类：低于红线即红灯
  table: string;
};

export const METRICS: MetricDef[] = [
  { key: "retention_coverage", label: "留样覆盖率", group: "process", kind: "rate", higherIsBetter: true, coverage: true, table: "校园食堂食品留样记录" },
  { key: "retention_ok_rate", label: "留样时长达标率", group: "process", kind: "rate", higherIsBetter: true, coverage: false, table: "校园食堂食品留样记录" },
  { key: "disinfection_rate", label: "消毒执行率", group: "process", kind: "rate", higherIsBetter: true, coverage: true, table: "校园食堂空气消毒" },
  { key: "alert_count", label: "温湿度预警次数", group: "process", kind: "count", higherIsBetter: false, coverage: false, table: "校园食堂后厨温湿度预警" },
  { key: "invoice_coverage", label: "索票索证覆盖率", group: "supply", kind: "rate", higherIsBetter: true, coverage: true, table: "校园食堂索票索证记录" },
  { key: "trace_coverage", label: "溯源覆盖率", group: "supply", kind: "rate", higherIsBetter: true, coverage: true, table: "校园食堂食材溯源（浙食链）" },
  { key: "supplier_concentration", label: "供应商集中度", group: "supply", kind: "rate", higherIsBetter: false, coverage: false, table: "校园食堂索票索证记录" },
];

/** 每个指标依赖的记录数字段：该地区在近 6 个月内这张表一条都没有，就视为「未接入」而不是「未执行」 */
export const METRIC_SOURCE: Record<MetricKey, (keyof MetricRow)[]> = {
  retention_coverage: ["retention_records"],
  retention_ok_rate: ["retention_records"],
  disinfection_rate: ["disinfection_records"],
  alert_count: ["alert_count"],
  invoice_coverage: ["invoice_records"],
  trace_coverage: ["trace_records", "invoice_records"],
  supplier_concentration: ["invoice_records"],
};

/** rows：同一地区近 6 个月的全部月度行 */
export function coveredMetrics(rows: MetricRow[]): Set<MetricKey> {
  const out = new Set<MetricKey>();
  for (const key of Object.keys(METRIC_SOURCE) as MetricKey[]) {
    if (METRIC_SOURCE[key].every((f) => rows.some((r) => Number(r[f] ?? 0) > 0))) out.add(key);
  }
  return out;
}

const ratio = (a: number, b: number): number | null => (b > 0 ? Math.min(1, a / b) : null);

export function metricValue(r: MetricRow, key: MetricKey): number | null {
  switch (key) {
    case "retention_coverage":
      return ratio(r.retention_days, r.open_days);
    case "retention_ok_rate":
      return ratio(r.retention_ok, r.retention_timed);
    case "disinfection_rate":
      return ratio(r.disinfection_days, r.open_days);
    case "invoice_coverage":
      return ratio(r.invoice_days, r.open_days);
    case "trace_coverage":
      return ratio(r.traced_products, r.invoice_products);
    case "supplier_concentration":
      return r.top_supplier_share == null ? null : Number(r.top_supplier_share);
    case "alert_count":
      return r.alert_count;
  }
}

/** 与 Postgres percentile_cont 相同的线性插值分位数 */
export function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = s[lo] ?? 0;
  const b = s[hi] ?? 0;
  return a + (b - a) * (pos - lo);
}

export type MetricResult = {
  key: MetricKey;
  value: number | null;
  regionMedian: number | null;
  regionCut: number | null;
  light: Light;
  reason: string | null;
  trend: { month: string; value: number | null }[];
};

/** 连续 n 个月下降（每次降幅 > minDrop） */
export function isDeclining(series: (number | null)[], n: number, minDrop: number): boolean {
  if (series.length < n + 1) return false;
  const tail = series.slice(-(n + 1));
  for (let i = 1; i < tail.length; i++) {
    const prev = tail[i - 1];
    const cur = tail[i];
    if (prev == null || cur == null || !(prev - cur > minDrop)) return false;
  }
  return true;
}

export function judgeMetric(
  def: MetricDef,
  value: number | null,
  regionValues: number[],
  history: (number | null)[],
  t: Thresholds,
): { light: Light; reason: string | null; median: number | null; cut: number | null } {
  const median = quantile(regionValues, 0.5);
  const cut = def.higherIsBetter ? quantile(regionValues, t.quartile) : quantile(regionValues, 1 - t.quartile);
  if (value == null) return { light: "gray", reason: "本月未见记录", median, cut };
  if (def.coverage && value < t.redCoverage)
    return { light: "red", reason: `低于 ${Math.round(t.redCoverage * 100)}% 红线`, median, cut };
  if (def.higherIsBetter && isDeclining([...history, value], t.declineMonths, t.minDrop))
    return { light: "red", reason: `连续 ${t.declineMonths} 个月下降`, median, cut };
  if (cut != null && regionValues.length >= 4) {
    if (def.higherIsBetter && value < cut) return { light: "yellow", reason: "低于同地区下四分位", median, cut };
    if (!def.higherIsBetter && value > cut) return { light: "yellow", reason: "高于同地区上四分位", median, cut };
  }
  return { light: "green", reason: null, median, cut };
}

export function riskScore(lights: Light[], t: Thresholds): number {
  const red = lights.filter((l) => l === "red").length;
  const yellow = lights.filter((l) => l === "yellow").length;
  return Math.min(t.cap, red * t.redPoints + yellow * t.yellowPoints);
}

export function overallLight(lights: Light[]): Light {
  if (lights.includes("red")) return "red";
  if (lights.includes("yellow")) return "yellow";
  if (lights.every((l) => l === "gray")) return "gray";
  return "green";
}

export const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`);
export const fmtMetric = (def: MetricDef, v: number | null) =>
  v == null ? "—" : def.kind === "count" ? `${Math.round(v * 10) / 10} 次` : pct(v);
