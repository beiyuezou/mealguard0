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
  gapRate: number;
  perCapitaQuartile: number;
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
  gapRate: 0.03,
  perCapitaQuartile: 0.25,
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
} & ReconRow;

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

// ============ 三条对账规则（队友方案）：数据未导入时一律 gray「未接入」 ============
export type ReconRow = {
  invoice_amount?: number | null;
  paid_amount?: number | null;
  gap_amount?: number | null;
  invoice_no_pay?: number | null;
  pay_no_invoice?: number | null;
  meal_spend?: number | null;
  diners?: number | null;
  swill_kg?: number | null;
  filings?: number | null;
  filings_matched?: number | null;
  filings_dup?: number | null;
};
export type ReconThresholds = { gapRate: number; perCapitaQuartile: number };
export const DEFAULT_RECON: ReconThresholds = { gapRate: 0.03, perCapitaQuartile: 0.25 };

export type RuleKey = "money" | "spend" | "batch";
export type RuleStatus = "ok" | "flag" | "gray";
export type RuleResult = {
  key: RuleKey;
  title: string;
  status: RuleStatus;
  value: number | null;
  display: string;
  formula: string;
  finding: string;
  who: string;
  what: string;
  tables: string[];
};

const n = (v: number | null | undefined) => (v == null ? null : Number(v));

/** 差值率 = Σ|票据 − 付款|（按供货主体）÷ Σ票据金额 */
export function moneyGapRate(r: ReconRow): number | null {
  const inv = n(r.invoice_amount), gap = n(r.gap_amount);
  return inv != null && inv > 0 && gap != null ? gap / inv : null;
}
export function perCapita(total: number | null | undefined, diners: number | null | undefined): number | null {
  const t = n(total), d = n(diners);
  return t != null && d != null && d > 0 ? t / d : null;
}
/** 与自身历史（最多 12 个月）上下四分位比较；历史少于 4 个月不判定 */
export function outsideOwnRange(value: number | null, history: number[], q: number): { out: boolean | null; lo: number | null; hi: number | null } {
  if (value == null || history.length < 4) return { out: null, lo: null, hi: null };
  const lo = quantile(history, q), hi = quantile(history, 1 - q);
  return { out: (lo != null && value < lo) || (hi != null && value > hi), lo, hi };
}
export function batchTraceRate(r: ReconRow): { rate: number | null; broken: number; dup: number } {
  const f = n(r.filings) ?? 0, m = n(r.filings_matched) ?? 0, d = n(r.filings_dup) ?? 0;
  return { rate: f > 0 ? m / f : null, broken: Math.max(0, f - m - d), dup: d };
}

const yuan = (v: number | null) => (v == null ? "—" : `${v.toFixed(2)} 元`);

/**
 * cover：该规则所需的数据表是否已经导入（全库层面）。未导入 → gray「未接入」，不编数字。
 * history：该食堂此前最多 12 个月的行（不含当月）。
 */
export function reconcileRules(cur: ReconRow, history: ReconRow[], t: ReconThresholds, cover: Record<RuleKey, boolean>): RuleResult[] {
  const out: RuleResult[] = [];
  // 规则一
  {
    const base = { key: "money" as const, title: "钱菜一致", formula: "差值率 = |Σ票据金额 − Σ付款金额| ÷ Σ票据金额（按 食堂+月份+供货主体 逐层比对）", tables: ["校园食堂索票索证记录（金额）", "资金流水"], who: "学校总务处 / 经费监管部门", what: "逐笔核对差额供货主体的票据号与付款摘要" };
    const rate = moneyGapRate(cur);
    if (!cover.money) out.push({ ...base, status: "gray", value: null, display: "未接入", finding: "该数据为受限开放，当前未接入（需要带金额的索票索证和资金流水）" });
    else if (rate == null) out.push({ ...base, status: "gray", value: null, display: "未见记录", finding: "本月未见票据金额或付款记录（未见记录不等于未执行）" });
    else {
      const flag = rate > t.gapRate;
      const extra = [cur.invoice_no_pay ? `有票无款 ${cur.invoice_no_pay} 家供货主体` : "", cur.pay_no_invoice ? `有款无票 ${cur.pay_no_invoice} 家供货主体` : ""].filter(Boolean).join("，");
      out.push({ ...base, status: flag ? "flag" : "ok", value: rate, display: pct(rate), finding: `票据 ${yuan(n(cur.invoice_amount))}，付款 ${yuan(n(cur.paid_amount))}，差值率 ${pct(rate)}${flag ? `，超过 ${pct(t.gapRate)}` : ""}${extra ? `；${extra}` : ""}` });
    }
  }
  // 规则二
  {
    const base = { key: "spend" as const, title: "支出与供餐一致", formula: "人均餐费 = 当月伙食费支出 ÷ 当月就餐人次；人均泔水 = 当月泔水重量 ÷ 当月就餐人次；与该食堂近 12 个月上下四分位比较", tables: ["伙食费收支", "校区用餐人数", "泔水"], who: "教育局经费科 / 学校膳委会", what: "核对当月就餐人次统计与伙食费支出明细" };
    const meal = perCapita(cur.meal_spend, cur.diners);
    const swill = perCapita(cur.swill_kg, cur.diners);
    if (!cover.spend) out.push({ ...base, status: "gray", value: null, display: "未接入", finding: "该数据为受限开放，当前未接入（需要伙食费、用餐人数或泔水数据）" });
    else if (meal == null && swill == null) out.push({ ...base, status: "gray", value: null, display: "未见记录", finding: "本月未见伙食费或就餐人次记录（未见记录不等于未执行）" });
    else {
      const mh = history.map((h) => perCapita(h.meal_spend, h.diners)).filter((v): v is number => v != null);
      const sh = history.map((h) => perCapita(h.swill_kg, h.diners)).filter((v): v is number => v != null);
      const mo = outsideOwnRange(meal, mh, t.perCapitaQuartile);
      const so = outsideOwnRange(swill, sh, t.perCapitaQuartile);
      const parts = [
        meal != null ? `人均餐费 ${yuan(meal)}${mo.out ? `，跳出自身历史区间（${yuan(mo.lo)}–${yuan(mo.hi)}）` : mo.out == null ? "（历史不足 4 个月，暂不判定）" : ""}` : "",
        swill != null ? `人均泔水 ${(swill * 1000).toFixed(0)} 克${so.out ? "，跳出自身历史区间" : ""}` : "",
      ].filter(Boolean);
      out.push({ ...base, status: mo.out || so.out ? "flag" : "ok", value: meal, display: meal != null ? yuan(meal) : `${((swill ?? 0) * 1000).toFixed(0)} 克`, finding: parts.join("；") });
    }
  }
  // 规则三
  {
    const base = { key: "batch" as const, title: "批次不断链", formula: "每条进货报备按 许可证+供货主体+到货日+品类 匹配合格证挂标 / 浙农码承诺证；单据自带批次号直接用；匹配不到 = 断链，匹配到多条 = 批次号重复", tables: ["进货报备", "合格证挂标", "浙农码承诺证"], who: "市场监管所 / 农业农村部门", what: "对断链和重复的报备单调取原始单据人工核对" };
    const b = batchTraceRate(cur);
    if (!cover.batch) out.push({ ...base, status: "gray", value: null, display: "未接入", finding: "当前未接入进货报备与合格证 / 浙农码数据，只能追溯到供应商" });
    else if (b.rate == null) out.push({ ...base, status: "gray", value: null, display: "未见记录", finding: "本月未见进货报备记录（未见记录不等于未执行）" });
    else out.push({ ...base, status: b.broken + b.dup > 0 ? "flag" : "ok", value: b.rate, display: pct(b.rate), finding: `报备 ${cur.filings} 条，可追溯 ${cur.filings_matched} 条（${pct(b.rate)}）；批次断链 ${b.broken} 条，批次号重复 ${b.dup} 条` });
  }
  return out;
}
