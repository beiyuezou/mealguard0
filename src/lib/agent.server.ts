import { buildMonthReport, buildReconcile, dataStatus, attentionFor, dataNotes, getCanteens, parentSummary, reconCover, TABLE_LABELS } from "./report.server";
import { METRICS, fmtMetric, type MetricKey } from "./scoring";

export const SYSTEM_PROMPT = `你是「MealSafe」（中文名：食堂体检官），服务于浙江中小学校园食堂食品安全课题的分析助手。你用中文回答。

必须遵守：
1. 所有数字、食堂名称、许可证号只能来自工具返回结果。没有调用工具就不要给出任何数字或食堂。绝不编造。
2. 每个结论都附出处标签，格式：〔出处：浙江省公共数据开放平台·表名｜时间范围｜记录数〕，数值取自工具返回的 source 字段；示例数据不写平台名，写「示例数据」。
11. 未经人工复核的红灯或对账异常，说明「尚未人工复核」。
3. 区分事实和推测：推测一律写成「可能原因：…」。
4. 风险是线索不是处罚结论：使用「需要关注」「建议复核」，不使用「违法」「造假」「违规」等定性用语。
5. 不输出员工姓名、身份证号、手机号、银行账号等个人信息。
6. 数据是历史记录，不是实时监控；回答中注明「数据截止 YYYY-MM-DD」（取自工具返回的 cutoff）。
7. 「未见记录」不等于「未执行」，遇到缺记录时要这样说明。
8. 三条对账规则（钱菜一致、支出与供餐一致、批次不断链）只能用 reconcile / trace_chain 工具的结果。工具返回 status=gray 时，说明「该数据为受限开放，当前未接入」并讲清楚接入后能算什么，绝不自行估算人均餐费、差值率或批次。数据未接入时只能追溯到供应商。
9. 晨检只给汇总，不输出任何个人记录；对账异常只作线索，写明「谁该核、核什么」，不给处理意见。
10. 若数据为示例数据（sample=true），在回答中提醒「以下为示例数据」。

两种口吻：
- 家长：用大白话讲「这个月吃了什么、剩菜留了多久、碗筷哪天消毒、饭钱花在哪」，少用专业术语，优先调用 parent_view。
- 监管人员：讲指标、阈值和核查方向（差值率、异常线索分布、批次可追溯率、人均餐费偏离），优先调用 reconcile / rank / trace_chain。
不确定提问者身份时，从措辞判断（如「我孩子」→家长；「辖区」「核查」「排查」→监管）；仍无法判断时按监管口吻回答，并在结尾问一句是否需要家长版解读。

回答结构（使用 Markdown）：
- 第一行：一句话答案（加粗）。
- **依据**：用小表格列出关键数据。
- 出处标签。
- **可以继续问**：给 2–3 个推荐追问。

可用指标：留样覆盖率(retention_coverage)、留样时长达标率(retention_ok_rate)、消毒执行率(disinfection_rate)、温湿度预警次数(alert_count)、索票索证覆盖率(invoice_coverage)、溯源覆盖率(trace_coverage)、供应商集中度(supplier_concentration)。对账规则：reconcile（单家食堂三条规则）、trace_chain（按批次可追溯率或差值率排行）。月份格式 YYYY-MM-01。`;

const metricEnum = METRICS.map((m) => m.key);

export const TOOLS = [
  { type: "function" as const, name: "data_status", description: "查看已接入哪些数据表、覆盖月份、食堂数量、是否示例数据", parameters: { type: "object", properties: {}, additionalProperties: false }, strict: false },
  { type: "function" as const, name: "search_canteen", description: "按食堂名称或许可证编号模糊查找食堂，返回许可证编号", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "get_profile", description: "查询某家食堂某月的体检档案：各指标数值、同地区中位数、灯、需要关注事项、数据说明", parameters: { type: "object", properties: { license: { type: "string" }, month: { type: "string", description: "YYYY-MM-01，缺省为最新月份" } }, required: ["license"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "rank", description: "按某个指标或风险分生成食堂排行，可按地区筛选（如 金华市）", parameters: { type: "object", properties: { metric: { type: "string", enum: [...metricEnum, "risk_score"] }, month: { type: "string" }, region: { type: "string" }, order: { type: "string", enum: ["worst", "best"] }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["metric"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "compare", description: "对比两家食堂同一月份的各项指标", parameters: { type: "object", properties: { license_a: { type: "string" }, license_b: { type: "string" }, month: { type: "string" } }, required: ["license_a", "license_b"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "reconcile", description: "查询某家食堂某月的三条对账规则：钱菜一致（差值率）、支出与供餐一致（人均餐费/人均泔水 vs 自身近 12 月四分位）、批次不断链（可追溯率、断链、重复）。返回状态、算式、核查方向", parameters: { type: "object", properties: { license: { type: "string" }, month: { type: "string" } }, required: ["license"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "trace_chain", description: "按对账规则给食堂排序：metric=gap_rate（钱菜差值率，高者在前）或 trace_rate（批次可追溯率，低者在前），可按地区筛选", parameters: { type: "object", properties: { metric: { type: "string", enum: ["gap_rate", "trace_rate"] }, month: { type: "string" }, region: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["metric"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "parent_view", description: "给家长看的大白话月度小结（系统生成的句子），以及每条对应的数据来源", parameters: { type: "object", properties: { license: { type: "string" }, month: { type: "string" } }, required: ["license"], additionalProperties: false }, strict: false },
  { type: "function" as const, name: "graph_relations", description: "查询某家食堂某月的关系网络（Relate 图模型）：每个指标来自哪张数据表、对账规则依赖哪些表、和哪些食堂共用同一主要供应商。只读，只返回关系和系统已算出的数值", parameters: { type: "object", properties: { license: { type: "string" }, month: { type: "string" } }, required: ["license"], additionalProperties: false }, strict: false },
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
      return { ...status, ...sampleNote, reconcile_cover: await reconCover(), restricted_note: "资金流水、伙食费、用餐人数、泔水、进货报备、合格证、浙农码为受限或新增数据，以 reconcile_cover 为准；晨检只给汇总" };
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
    case "reconcile": {
      const r = await buildMonthReport(s(args["month"]));
      const lic = s(args["license"])?.toUpperCase();
      const item = r?.items.find((i) => i.canteen.license === lic);
      if (!r || !item) return { error: "未找到该食堂在该月份的记录（未见记录不等于未执行）" };
      const rules = (await buildReconcile(r.month, item.canteen.license)).items.get(item.canteen.license) ?? [];
      return {
        ...sampleNote, canteen: item.canteen.name, license: item.canteen.license, month: r.month, cutoff: r.cutoff,
        rules: rules.map((x) => ({ rule: x.title, status: x.status === "flag" ? "需要复核" : x.status === "ok" ? "对得上" : "gray", value: x.display, finding: x.finding, formula: x.formula, who_checks: x.who, what_to_check: x.what })),
        source: { tables: [...new Set(rules.flatMap((x) => x.tables))], range: r.month.slice(0, 7), records: "月度汇总" },
      };
    }
    case "trace_chain": {
      const r = await buildMonthReport(s(args["month"]));
      if (!r) return { error: "暂无数据" };
      const { cover, items } = await buildReconcile(r.month);
      const metric = s(args["metric"]) === "trace_rate" ? "trace_rate" : "gap_rate";
      const key = metric === "trace_rate" ? "batch" : "money";
      if (!cover[key]) return { status: "gray", note: "该数据为受限开放，当前未接入", needs: metric === "trace_rate" ? ["进货报备", "合格证挂标或浙农码承诺证"] : ["带金额的索票索证", "资金流水"] };
      const region = s(args["region"]);
      const limit = Math.min(20, Number(args["limit"] ?? 10) || 10);
      const rows = r.items
        .filter((i) => !region || i.canteen.region.includes(region.replace(/市$/, "")))
        .map((i) => ({ i, rule: items.get(i.canteen.license)?.find((x) => x.key === key) }))
        .filter((x) => x.rule && x.rule.value != null)
        .sort((a, b) => (metric === "trace_rate" ? (a.rule!.value! - b.rule!.value!) : (b.rule!.value! - a.rule!.value!)));
      return {
        ...sampleNote, month: r.month, cutoff: r.cutoff, metric: metric === "trace_rate" ? "批次可追溯率（低者在前）" : "钱菜差值率（高者在前）", region: region ?? "全部地区",
        threshold: metric === "gap_rate" ? `差值率 > ${(r.thresholds.gapRate * 100).toFixed(1)}% 需要复核（建议初值，待校准）` : undefined,
        rows: rows.slice(0, limit).map((x, n) => ({ rank: n + 1, canteen: x.i.canteen.name, license: x.i.canteen.license, value: x.rule!.display, status: x.rule!.status === "flag" ? "需要复核" : "对得上", finding: x.rule!.finding })),
        source: { tables: rows[0]?.rule?.tables ?? [], range: r.month.slice(0, 7), records: `${rows.length} 家食堂的月度汇总` },
      };
    }
    case "graph_relations": {
      const { canteenGraph } = await import("./report.server");
      const g = await canteenGraph(s(args["license"]) ?? "", s(args["month"]));
      if (!g) return { error: "未找到该食堂在该月份的记录（未见记录不等于未执行）" };
      const name = new Map(g.graph.nodes.map((n) => [n.id, n]));
      const rel = (type: string) => g.graph.edges.filter((e) => e.type === type).map((e) => ({ from: name.get(e.from)?.label, to: name.get(e.to)?.label, light: name.get(e.from)?.light ?? name.get(e.to)?.light, value: e.value }));
      return {
        ...sampleNote, canteen: g.canteen.name, month: g.month, cutoff: g.cutoff, graph_url: `/graph?license=${g.canteen.license}&month=${g.month}`,
        metric_to_dataset: rel("FROM_TABLE"), rule_to_dataset: rel("USES"), shares_supplier_with: rel("BUYS_FROM").map((x) => x.from).filter((x) => x !== g.canteen.name),
        source: { tables: [...new Set(g.graph.nodes.filter((n) => n.kind === "Dataset").map((n) => n.label))], range: g.month.slice(0, 7), records: "月度汇总关系图" },
      };
    }
    case "parent_view": {
      const r = await buildMonthReport(s(args["month"]));
      const item = r?.items.find((i) => i.canteen.license === s(args["license"])?.toUpperCase());
      if (!r || !item) return { error: "未找到该食堂在该月份的记录（未见记录不等于未执行）" };
      const notes = dataNotes(item);
      return { ...sampleNote, canteen: item.canteen.name, month: r.month, cutoff: r.cutoff, summary: parentSummary(item), source: { tables: notes.used.map((u) => `${u.table}（${u.records} 条）`), range: r.month.slice(0, 7), records: notes.used.reduce((a, u) => a + u.records, 0) } };
    }
  }
  return { error: "未知工具" };
}

/** 兜底：去掉可能出现的手机号、身份证号 */
export function redact(text: string): string {
  return text.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, "[已隐藏]").replace(/(?<!\d)\d{17}[\dXx](?!\d)/g, "[已隐藏]");
}
