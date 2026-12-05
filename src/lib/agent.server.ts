import { buildMonthReport, dataStatus, attentionFor, dataNotes, getCanteens, TABLE_LABELS } from "./report.server";
import { METRICS, fmtMetric, type MetricKey } from "./scoring";

export const SYSTEM_PROMPT = `你是「食堂体检官」，服务于浙江中小学校园食堂食品安全课题的分析助手。你用中文回答。

必须遵守：
1. 所有数字、食堂名称、许可证号只能来自工具返回结果。没有调用工具就不要给出任何数字或食堂。绝不编造。
2. 每个结论都附出处标签，格式：〔出处：表名｜时间范围｜记录数〕，数值取自工具返回的 source 字段。
3. 区分事实和推测：推测一律写成「可能原因：…」。
4. 风险是线索不是处罚结论：使用「需要关注」「建议复核」，不使用「违法」「造假」「违规」等定性用语。
5. 不输出员工姓名、身份证号、手机号、银行账号等个人信息。
6. 数据是历史记录，不是实时监控；回答中注明「数据截止 YYYY-MM-DD」（取自工具返回的 cutoff）。
7. 「未见记录」不等于「未执行」，遇到缺记录时要这样说明。
8. 不计算人均餐费（没有中小学就餐人数数据）；不声称能追溯到某一批菜（开放数据没有批次号，只能追溯到供应商）。
9. 被问到晨检、泔水、资金流水、伙食费等受限数据时，回答「该数据为受限开放，当前未接入」。
10. 若数据为示例数据（sample=true），在回答中提醒「以下为示例数据」。

回答结构（使用 Markdown）：
- 第一行：一句话答案（加粗）。
- **依据**：用小表格列出关键数据。
- 出处标签。
- **可以继续问**：给 2–3 个推荐追问。

可用指标：留样覆盖率(retention_coverage)、留样时长达标率(retention_ok_rate)、消毒执行率(disinfection_rate)、温湿度预警次数(alert_count)、索票索证覆盖率(invoice_coverage)、溯源覆盖率(trace_coverage)、供应商集中度(supplier_concentration)。月份格式 YYYY-MM-01。`;

const metricEnum = METRICS.map((m) => m.key);

export const TOOLS = [
  { type: "function" as const, name: "data_status", description: "查看已接入哪些数据表、覆盖月份、食堂数量、是否示例数据", parameters: { type: "object", properties: {}, additionalProperties: false }, strict: false },
  { type: "function" as const, name: "search_canteen", description: "按食堂名称或许可证编号模糊查找食堂，返回许可证编号", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "get_profile", description: "查询某家食堂某月的体检档案：各指标数值、同地区中位数、灯、需要关注事项、数据说明", parameters: { type: "object", properties: { license: { type: "string" }, month: { type: "string", description: "YYYY-MM-01，缺省为最新月份" } }, required: ["license"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "rank", description: "按某个指标或风险分生成食堂排行，可按地区筛选（如 金华市）", parameters: { type: "object", properties: { metric: { type: "string", enum: [...metricEnum, "risk_score"] }, month: { type: "string" }, region: { type: "string" }, order: { type: "string", enum: ["worst", "best"] }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["metric"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "compare", description: "对比两家食堂同一月份的各项指标", parameters: { type: "object", properties: { license_a: { type: "string" }, license_b: { type: "string" }, month: { type: "string" } }, required: ["license_a", "license_b"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "trend", description: "查看某家食堂某指标近 6 个月趋势", parameters: { type: "object", properties: { license: { type: "string" }, metric: { type: "string", enum: metricEnum }, month: { type: "string" } }, required: ["license", "metric"], additionalProperties: false }, strict: false },
];

type Args = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const label = (k: string) => METRICS.find((m) => m.key === k)?.label ?? k;

export async function runTool(name: string, args: Args): Promise<unknown> {
  const status = await dataStatus();
  const sampleNote = status.sampleOnly ? { sample: true, note: "当前全部为示例数据" } : {};
  switch (name) {
    case "data_status":
      return { ...status, ...sampleNote, restricted: ["晨检", "泔水", "资金流水", "伙食费"] };
    case "search_canteen": {
      const q = (s(args["query"]) ?? "").toUpperCase();
      const all = [...(await getCanteens()).values()];
      return { matches: all.filter((c) => c.license.includes(q) || c.name.includes(s(args["query"]) ?? "")).slice(0, 10).map((c) => ({ license: c.license, name: c.name, region: c.region })) };
    }
    case "get_profile": {
      const r = await buildMonthReport(s(args["month"]));
      const item = r?.items.find((i) => i.canteen.license === s(args["license"])?.toUpperCase());
      if (!r || !item) return { error: "未找到该食堂在该月份的记录（未见记录不等于未执行）" };
      const notes = dataNotes(item);
      return {
        ...sampleNote,
        canteen: item.canteen.name, license: item.canteen.license, region: item.canteen.region, month: r.month, cutoff: r.cutoff,
        light: item.light, risk_score: item.score,
        metrics: item.results.map((x) => { const d = METRICS.find((m) => m.key === x.key)!; return { metric: d.label, value: fmtMetric(d, x.value), region_median: fmtMetric(d, x.regionMedian), light: x.light, reason: x.reason }; }),
        attention: attentionFor(item),
        alert_unhandled: item.row.alert_unhandled,
        open_days: notes.openDays, open_days_source: notes.openDaysSource,
        source: { tables: notes.used.map((u) => `${u.table}（${u.records} 条）`), range: r.month.slice(0, 7), records: notes.used.reduce((a, u) => a + u.records, 0) },
        missing_tables: notes.missing,
      };
    }
    case "rank": {
      const r = await buildMonthReport(s(args["month"]));
      if (!r) return { error: "暂无数据" };
      const metric = s(args["metric"]) ?? "risk_score";
      const region = s(args["region"]);
      const worst = (s(args["order"]) ?? "worst") === "worst";
      const limit = Math.min(20, Number(args["limit"] ?? 10) || 10);
      let items = r.items.filter((i) => !region || i.canteen.region.includes(region.replace(/市$/, "")));
      const def = METRICS.find((m) => m.key === metric);
      const val = (i: (typeof items)[number]) => (def ? (i.results.find((x) => x.key === def.key)?.value ?? null) : i.score);
      items = items.filter((i) => val(i) != null);
      const higherBad = def ? !def.higherIsBetter : true;
      items.sort((a, b) => ((val(a) ?? 0) - (val(b) ?? 0)) * (worst === higherBad ? -1 : 1));
      const tableName = def ? def.table : "全部体检指标";
      return {
        ...sampleNote, month: r.month, cutoff: r.cutoff, metric: def ? def.label : "风险分", region: region ?? "全部地区",
        rows: items.slice(0, limit).map((i, n) => ({ rank: n + 1, canteen: i.canteen.name, license: i.canteen.license, region: i.canteen.region, value: def ? fmtMetric(def, val(i)) : i.score, light: def ? i.results.find((x) => x.key === def.key)?.light : i.light })),
        source: { tables: [tableName], range: r.month.slice(0, 7), records: items.length + " 家食堂的月度汇总" },
      };
    }
    case "compare": {
      const r = await buildMonthReport(s(args["month"]));
      const a = r?.items.find((i) => i.canteen.license === s(args["license_a"])?.toUpperCase());
      const b = r?.items.find((i) => i.canteen.license === s(args["license_b"])?.toUpperCase());
      if (!r || !a || !b) return { error: "至少一家食堂在该月份未见记录" };
      return {
        ...sampleNote, month: r.month, cutoff: r.cutoff,
        a: { canteen: a.canteen.name, risk_score: a.score, light: a.light }, b: { canteen: b.canteen.name, risk_score: b.score, light: b.light },
        metrics: METRICS.map((d) => ({ metric: d.label, a: fmtMetric(d, a.results.find((x) => x.key === d.key)?.value ?? null), b: fmtMetric(d, b.results.find((x) => x.key === d.key)?.value ?? null) })),
        source: { tables: Object.values(TABLE_LABELS).slice(0, 6), range: r.month.slice(0, 7), records: `${dataNotes(a).used.reduce((x, u) => x + u.records, 0) + dataNotes(b).used.reduce((x, u) => x + u.records, 0)}` },
      };
    }
    case "trend": {
      const r = await buildMonthReport(s(args["month"]));
      const item = r?.items.find((i) => i.canteen.license === s(args["license"])?.toUpperCase());
      const key = s(args["metric"]) as MetricKey | undefined;
      const def = METRICS.find((m) => m.key === key);
      if (!r || !item || !def) return { error: "未找到该食堂或指标" };
      const res = item.results.find((x) => x.key === def.key)!;
      return {
        ...sampleNote, canteen: item.canteen.name, metric: label(def.key), cutoff: r.cutoff,
        trend: res.trend.map((t) => ({ month: t.month.slice(0, 7), value: fmtMetric(def, t.value) })),
        source: { tables: [def.table], range: `${res.trend[0]?.month.slice(0, 7)} 至 ${r.month.slice(0, 7)}`, records: "6 个月月度汇总" },
      };
    }
  }
  return { error: "未知工具" };
}

/** 兜底：去掉可能出现的手机号、身份证号 */
export function redact(text: string): string {
  return text.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, "[已隐藏]").replace(/(?<!\d)\d{17}[\dXx](?!\d)/g, "[已隐藏]");
}
