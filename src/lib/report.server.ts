import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  DEFAULT_THRESHOLDS,
  METRICS,
  coveredMetrics,
  fmtMetric,
  judgeMetric,
  metricValue,
  overallLight,
  pct,
  riskScore,
  reconcileRules,
  type RuleKey,
  type RuleResult,
  type Light,
  type MetricKey,
  type MetricResult,
  type MetricRow,
  type Thresholds,
} from "./scoring";

export type Canteen = { license: string; name: string; region: string; is_sample: boolean };

export const TABLE_LABELS: Record<string, string> = {
  retention: "校园食堂食品留样记录",
  invoice: "校园食堂索票索证记录",
  temp_alert: "校园食堂后厨温湿度预警",
  disinfection: "校园食堂空气消毒",
  trace: "校园食堂食材溯源（浙食链）",
  menu: "校园食堂每周食谱",
  check: "AI 抓拍 / 食安抽考 / 监督抽检",
};

export async function getThresholds(): Promise<Thresholds> {
  const { data } = await supabaseAdmin.from("app_settings").select("thresholds").eq("id", 1).maybeSingle();
  const saved = (data?.thresholds ?? {}) as Partial<Thresholds>;
  return { ...DEFAULT_THRESHOLDS, ...saved };
}

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw new Error("读取数据失败");
    out.push(...(data ?? []));
    if (!data || data.length < size) break;
  }
  return out;
}

export async function listMonths(): Promise<string[]> {
  const { data, error } = await supabaseAdmin.rpc("list_months");
  if (error) throw new Error("读取月份失败");
  return ((data ?? []) as unknown as (string | { list_months: string })[]).map((r) => (typeof r === "string" ? r : r.list_months));
}

export async function getCanteens(): Promise<Map<string, Canteen>> {
  const rows = await fetchAll<Canteen>((a, b) => supabaseAdmin.from("canteens").select("*").order("license").range(a, b));
  return new Map(rows.map((c) => [c.license, c]));
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + delta, 1));
  return d.toISOString().slice(0, 10);
}

async function loadRows(fromMonth: string, toMonth: string, license?: string): Promise<MetricRow[]> {
  return fetchAll<MetricRow>((a, b) => {
    let q = supabaseAdmin.from("monthly_metrics").select("*").gte("month", fromMonth).lte("month", toMonth);
    if (license) q = q.eq("license", license);
    return q.order("license").order("month").range(a, b) as unknown as PromiseLike<{ data: MetricRow[] | null; error: unknown }>;
  });
}

export type CanteenMonth = {
  canteen: Canteen;
  month: string;
  row: MetricRow;
  results: MetricResult[];
  light: Light;
  score: number;
  mainIssues: string[];
};

export type MonthReport = { month: string; months: string[]; items: CanteenMonth[]; thresholds: Thresholds; cutoff: string };

export async function buildMonthReport(month?: string): Promise<MonthReport | null> {
  const months = await listMonths();
  if (months.length === 0) return null;
  const m = month && months.includes(month) ? month : (months[months.length - 1] as string);
  const t = await getThresholds();
  const canteens = await getCanteens();
  const rows = await loadRows(shiftMonth(m, -5), m);
  const byLicense = new Map<string, MetricRow[]>();
  for (const r of rows) {
    const list = byLicense.get(r.license) ?? [];
    list.push(r);
    byLicense.set(r.license, list);
  }
  const current = rows.filter((r) => r.month === m);
  const trendMonths = Array.from({ length: 6 }, (_, i) => shiftMonth(m, i - 5));
  const regionCover = new Map<string, Set<string>>();
  for (const region of new Set([...canteens.values()].map((c) => c.region))) {
    regionCover.set(region, coveredMetrics(rows.filter((r) => canteens.get(r.license)?.region === region)));
  }
  const items: CanteenMonth[] = [];
  for (const row of current) {
    const canteen = canteens.get(row.license);
    if (!canteen) continue;
    const peers = current.filter((r) => canteens.get(r.license)?.region === canteen.region);
    const hist = byLicense.get(row.license) ?? [];
    const cover = regionCover.get(canteen.region) ?? new Set();
    const results: MetricResult[] = METRICS.map((def) => {
      if (!cover.has(def.key)) {
        return { key: def.key, value: null, regionMedian: null, regionCut: null, light: "gray" as Light, reason: "该地区尚未接入这张表", trend: trendMonths.map((tm) => ({ month: tm, value: null })) };
      }
      const value = metricValue(row, def.key);
      const regionValues = peers.map((p) => metricValue(p, def.key)).filter((v): v is number => v != null);
      const history = hist.filter((h) => h.month < m).map((h) => metricValue(h, def.key));
      const j = judgeMetric(def, value, regionValues, history, t);
      return {
        key: def.key,
        value,
        regionMedian: j.median,
        regionCut: j.cut,
        light: j.light,
        reason: j.reason,
        trend: trendMonths.map((tm) => {
          const h = hist.find((x) => x.month === tm);
          return { month: tm, value: h ? metricValue(h, def.key) : null };
        }),
      };
    });
    const lights = results.map((r) => r.light);
    items.push({
      canteen,
      month: m,
      row,
      results,
      light: overallLight(lights),
      score: riskScore(lights, t),
      mainIssues: results
        .filter((r) => r.light === "red" || r.light === "yellow")
        .sort((a, b) => (a.light === b.light ? 0 : a.light === "red" ? -1 : 1))
        .map((r) => METRICS.find((d) => d.key === r.key)?.label ?? r.key),
    });
  }
  items.sort((a, b) => b.score - a.score || a.canteen.name.localeCompare(b.canteen.name, "zh"));
  const end = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
  return { month: m, months, items, thresholds: t, cutoff: end };
}

export async function dataStatus() {
  const { data: ds } = await supabaseAdmin.from("datasets").select("table_type,is_sample,row_count,status").eq("status", "done").eq("review_status", "approved");
  const tables = [...new Set((ds ?? []).filter((d) => d.row_count > 0).map((d) => d.table_type))];
  const months = await listMonths();
  const { count } = await supabaseAdmin.from("canteens").select("*", { count: "exact", head: true });
  const sampleOnly = (ds ?? []).length > 0 && (ds ?? []).every((d) => d.is_sample);
  const hasSample = (ds ?? []).some((d) => d.is_sample);
  return {
    tables: tables.map((t) => TABLE_LABELS[t] ?? t),
    tableCount: tables.length,
    firstMonth: months[0] ?? null,
    lastMonth: months[months.length - 1] ?? null,
    canteenCount: count ?? 0,
    sampleOnly,
    hasSample,
  };
}

const ATTENTION: Record<MetricKey, { finding: (v: string) => string; cause: string; advice: string }> = {
  retention_coverage: {
    finding: (v) => `本月有留样记录的开餐日占 ${v}`,
    cause: "可能原因：部分餐次未登记留样，或留样记录未及时上传平台",
    advice: "建议复核：抽查未见记录日期的留样柜与纸质台账",
  },
  retention_ok_rate: {
    finding: (v) => `留样满 48 小时的记录占 ${v}`,
    cause: "可能原因：提前销样，或销样时间填写有误",
    advice: "建议复核：核对销样登记时间与留样柜实物情况",
  },
  disinfection_rate: {
    finding: (v) => `有空气消毒记录的开餐日占 ${v}`,
    cause: "可能原因：消毒设备未联网上报，或个别日期未执行",
    advice: "建议复核：检查消毒设备运行日志与人工记录",
  },
  alert_count: {
    finding: (v) => `本月温湿度预警 ${v}`,
    cause: "可能原因：后厨通风或制冷设备状态不佳，或传感器位置不当",
    advice: "建议改进：检查设备运行状态，并落实预警后的处置登记",
  },
  invoice_coverage: {
    finding: (v) => `有索票索证（进货）记录的开餐日占 ${v}`,
    cause: "可能原因：集中采购日较少，或部分进货未登记",
    advice: "建议复核：对照进货单据与平台登记，确认是否漏登",
  },
  trace_coverage: {
    finding: (v) => `进货品名中能在浙食链找到溯源记录的占 ${v}`,
    cause: "可能原因：品名写法不一致，或部分食材未扫码入链",
    advice: "建议改进：统一品名写法，督促供应商完成浙食链赋码",
  },
  supplier_concentration: {
    finding: (v) => `第一大供货主体占进货记录的 ${v}`,
    cause: "可能原因：采用单一配送商集中配送（这本身不一定是问题）",
    advice: "建议关注：确认主要供应商资质与备选供应渠道",
  },
};

export type Attention = { key: MetricKey; light: Light; finding: string; cause: string; advice: string };

export function attentionFor(item: CanteenMonth): Attention[] {
  return item.results
    .filter((r) => r.light === "red" || r.light === "yellow")
    .sort((a, b) => (a.light === b.light ? 0 : a.light === "red" ? -1 : 1))
    .slice(0, 3)
    .map((r) => {
      const def = METRICS.find((d) => d.key === r.key)!;
      const a = ATTENTION[r.key];
      return {
        key: r.key,
        light: r.light,
        finding: `${a.finding(fmtMetric(def, r.value))}，${r.reason ?? ""}（同地区中位数 ${fmtMetric(def, r.regionMedian)}）`,
        cause: a.cause,
        advice: a.advice,
      };
    });
}

export function parentSummary(item: CanteenMonth): string[] {
  const v = (k: MetricKey) => item.results.find((r) => r.key === k)?.value ?? null;
  const out: string[] = [];
  const rc = v("retention_coverage");
  const ro = v("retention_ok_rate");
  if (rc != null) {
    const head = rc >= 0.98 ? "这个月每顿饭基本都留了样" : rc >= 0.8 ? "这个月大多数开饭的日子都留了样" : "这个月有不少开饭的日子没看到留样登记";
    out.push(ro != null ? `${head}，其中 ${Math.round(ro * 100)}% 的样品留够了两天。` : `${head}。`);
  } else out.push("这个月暂时没有看到留样登记。");
  const ds = v("disinfection_rate");
  if (ds != null) out.push(ds >= 0.9 ? "厨房的空气消毒几乎每天都做了。" : `厨房空气消毒每 10 天里约有 ${Math.round(ds * 10)} 天有记录。`);
  const tr = v("trace_coverage");
  if (tr != null) out.push(tr >= 0.8 ? "买来的食材大部分都能查到来源。" : `买来的食材里，约 ${Math.round(tr * 100)}% 能查到来源，还有提升空间。`);
  const al = v("alert_count");
  if (al != null) out.push(al === 0 ? "后厨温度和湿度一直正常，没有报警。" : `后厨温度湿度报警了 ${al} 次，${item.row.alert_unhandled === 0 ? "都已经处理好了。" : "有几次还没看到处理记录。"}`);
  out.push(item.light === "green" ? "总体来看，这个月表现良好。" : "有几项记录需要学校再核对一下，这只是提醒，不是处罚结论。");
  return out.slice(0, 5);
}

export function dataNotes(item: CanteenMonth) {
  const r = item.row;
  const used = [
    { table: TABLE_LABELS["retention"]!, records: r.retention_records },
    { table: TABLE_LABELS["disinfection"]!, records: r.disinfection_records },
    { table: TABLE_LABELS["temp_alert"]!, records: r.alert_count },
    { table: TABLE_LABELS["invoice"]!, records: r.invoice_records },
    { table: TABLE_LABELS["trace"]!, records: r.trace_records },
    { table: TABLE_LABELS["menu"]!, records: r.menu_records },
    { table: TABLE_LABELS["check"]!, records: r.check_count },
  ];
  return {
    used: used.filter((u) => u.records > 0),
    missing: used.filter((u) => u.records === 0).map((u) => u.table),
    openDays: r.open_days,
    openDaysSource: r.menu_records > 0 ? "按每周食谱中的开餐日统计" : "未接入食谱，按当月工作日估算",
  };
}

export const describeValue = pct;

// ============ 对账规则 ============
export const RECON_TABLES: Record<string, string> = {
  fund_flow: "资金流水", meal_fee: "伙食费收支", diners: "校区用餐人数", swill: "泔水",
  purchase_filing: "进货报备", cert_tag: "合格证挂标", znm_promise: "浙农码承诺证",
};
Object.assign(TABLE_LABELS, RECON_TABLES);

export async function reconCover(): Promise<Record<RuleKey, boolean>> {
  const { data } = await supabaseAdmin.from("datasets").select("table_type,row_count").eq("status", "done").eq("review_status", "approved").gt("row_count", 0);
  const has = new Set((data ?? []).map((d) => d.table_type));
  return { money: has.has("fund_flow"), spend: has.has("meal_fee") || has.has("diners") || has.has("swill"), batch: has.has("purchase_filing") && (has.has("cert_tag") || has.has("znm_promise")) };
}

export type ReconItem = { license: string; rules: RuleResult[] };

/** 指定月份每家食堂的三条规则结果（历史取前 12 个月） */
export async function buildReconcile(month: string, license?: string): Promise<{ cover: Record<RuleKey, boolean>; items: Map<string, RuleResult[]> }> {
  const t = await getThresholds();
  const cover = await reconCover();
  const rows = await loadRows(shiftMonth(month, -12), month, license);
  const by = new Map<string, MetricRow[]>();
  for (const r of rows) by.set(r.license, [...(by.get(r.license) ?? []), r]);
  const items = new Map<string, RuleResult[]>();
  for (const [lic, list] of by) {
    const cur = list.find((r) => r.month === month);
    if (!cur) continue;
    items.set(lic, reconcileRules(cur, list.filter((r) => r.month < month), t, cover));
  }
  return { cover, items };
}

// ============ 关系图（Relate） ============
/** 一家食堂一个月的关系网络；数值全部来自上面已算好的体检与对账结果 */
export async function canteenGraph(license: string, month?: string) {
  const { buildCanteenGraph } = await import("./graph");
  const report = await buildMonthReport(month);
  const item = report?.items.find((i) => i.canteen.license === license.toUpperCase());
  if (!report || !item) return null;
  const rules = (await buildReconcile(report.month, item.canteen.license)).items.get(item.canteen.license) ?? [];
  const sup = item.row.top_supplier;
  const peers = sup ? report.items.filter((i) => i.row.top_supplier === sup).slice(0, 12).map((i) => ({ license: i.canteen.license, name: i.canteen.name })) : [];
  const graph = buildCanteenGraph({
    canteen: item.canteen, month: report.month, light: item.light, score: item.score,
    metrics: item.results.map((r) => { const d = METRICS.find((m) => m.key === r.key)!; return { key: d.key, label: d.label, table: d.table, value: fmtMetric(d, r.value), light: r.light }; }),
    supplier: sup ? { name: sup, share: item.row.top_supplier_share == null ? "—" : pct(Number(item.row.top_supplier_share)) } : null,
    peers,
    rules: rules.map((r) => ({ key: r.key, title: r.title, tables: r.tables, status: r.status === "flag" ? "yellow" : r.status === "ok" ? "green" : "gray" })),
  });
  return { month: report.month, months: report.months, cutoff: report.cutoff, canteen: item.canteen, sample: item.canteen.is_sample, graph };
}
