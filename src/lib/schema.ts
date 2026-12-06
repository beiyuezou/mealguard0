// 各张表的标准字段（导入时把 CSV 列对应到这些字段）
// aliases 取自浙江公共数据开放平台各数据集的真实字段名，用于自动对应列。
export type TableType = "retention" | "invoice" | "temp_alert" | "disinfection" | "trace" | "menu" | "check"
  | "fund_flow" | "meal_fee" | "diners" | "swill" | "purchase_filing" | "cert_tag" | "znm_promise";
export type FieldDef = { key: string; label: string; required?: boolean; kind: "text" | "datetime" | "date" | "number"; aliases?: string[] };

const COMMON: FieldDef[] = [
  { key: "license", label: "食品经营许可证编号", required: true, kind: "text", aliases: ["食堂食品经营许可证编号", "食品经营许可证编号", "许可证编号"] },
  { key: "canteen_name", label: "食堂名称", kind: "text", aliases: ["食堂名称", "单位名称", "商户名称", "学校名称"] },
  { key: "region", label: "地区（市/区县，或行政区划代码）", kind: "text", aliases: ["机构所在行政区划代码", "行政区划代码", "所在区（县）", "地区"] },
  { key: "status", label: "数据状态", kind: "text", aliases: ["数据状态"] },
];

export const TABLES: { type: TableType; label: string; dateField: string; fields: FieldDef[] }[] = [
  { type: "retention", label: "校园食堂食品留样记录", dateField: "sample_at", fields: [...COMMON,
    { key: "sample_at", label: "留样时间", required: true, kind: "datetime", aliases: ["留样时间"] },
    { key: "destroy_at", label: "销样时间", kind: "datetime", aliases: ["销样时间"] },
    { key: "meal", label: "餐次", kind: "text", aliases: ["留样餐次", "餐次"] },
    { key: "dish", label: "菜品", kind: "text", aliases: ["菜品名称", "菜品"] }] },
  { type: "invoice", label: "校园食堂索票索证记录", dateField: "delivered_on", fields: [...COMMON,
    { key: "delivered_on", label: "送达日期", required: true, kind: "date", aliases: ["送达日期", "配送日期"] },
    { key: "order_no", label: "配送单号", kind: "text", aliases: ["配送单号"] },
    { key: "supplier", label: "供货主体", kind: "text", aliases: ["配送单位名称", "供货主体", "供应商名称"] },
    { key: "product", label: "品名", kind: "text", aliases: ["食材名称", "品名", "食品名称"] },
    { key: "amount", label: "金额（元）", kind: "number", aliases: ["金额", "票据金额", "进货金额", "总金额"] }] },
  { type: "temp_alert", label: "校园食堂后厨温湿度预警", dateField: "alert_at", fields: [...COMMON,
    { key: "alert_at", label: "预警时间", required: true, kind: "datetime", aliases: ["预警时间"] },
    { key: "reading", label: "读数（温度）", kind: "text", aliases: ["预警温度", "读数"] },
    { key: "humidity", label: "湿度", kind: "text", aliases: ["预警湿度"] },
    { key: "handling", label: "处置情况", kind: "text", aliases: ["处理状态", "处置情况"] },
    { key: "duration_min", label: "持续时长（分钟）", kind: "number", aliases: ["持续时长"] }] },
  { type: "disinfection", label: "校园食堂空气消毒", dateField: "start_at", fields: [...COMMON,
    { key: "start_at", label: "消毒起始时间", required: true, kind: "datetime", aliases: ["消毒起始时间", "消毒开始时间"] },
    { key: "end_at", label: "消毒结束时间", kind: "datetime", aliases: ["消毒结束时间"] },
    { key: "duration_min", label: "时长（分钟，没有结束时间时用）", kind: "number", aliases: ["消毒时长"] }] },
  { type: "trace", label: "校园食堂食材溯源（浙食链）", dateField: "record_date", fields: [...COMMON,
    { key: "record_date", label: "日期（无业务日期时用创建时间）", required: true, kind: "date", aliases: ["日期", "创建时间"] },
    { key: "food_name", label: "食品名称", kind: "text", aliases: ["食品名称", "食材名称"] },
    { key: "quantity", label: "数量", kind: "text", aliases: ["食品质量数量"] }] },
  { type: "menu", label: "校园食堂每周食谱", dateField: "menu_date", fields: [...COMMON,
    { key: "menu_date", label: "日期", required: true, kind: "date", aliases: ["日期"] },
    { key: "meal", label: "餐次 / 菜品类型", kind: "text", aliases: ["餐次", "菜品类型"] },
    { key: "dish", label: "菜品", kind: "text", aliases: ["菜品名称"] }] },
  { type: "check", label: "AI 抓拍 / 食安抽考 / 监督抽检", dateField: "check_date", fields: [...COMMON,
    { key: "check_date", label: "日期", required: true, kind: "date", aliases: ["抓拍时间", "抽考时间", "抽检时间"] },
    { key: "source", label: "来源（不对应时按文件自动判断）", kind: "text" },
    { key: "result", label: "结果", kind: "text", aliases: ["违规类型", "抽考结果", "抽检结果"] }] },
  { type: "fund_flow", label: "资金流水", dateField: "pay_date", fields: [...COMMON.map((f) => (f.key === "license" ? { ...f, required: false, label: "食品经营许可证编号（缺省时按票据号回连）" } : f)),
    { key: "pay_date", label: "日期", required: true, kind: "date", aliases: ["交易日期", "支付日期", "付款日期", "日期"] },
    { key: "payer", label: "付款方", kind: "text", aliases: ["付款方", "付款单位", "付款人"] },
    { key: "payee", label: "收款方（供货主体）", kind: "text", aliases: ["收款方", "收款单位", "收款人"] },
    { key: "amount", label: "金额（元）", required: true, kind: "number", aliases: ["金额", "交易金额", "付款金额"] },
    { key: "summary", label: "摘要", kind: "text", aliases: ["摘要", "用途"] },
    { key: "bill_no", label: "票据号", kind: "text", aliases: ["票据号", "发票号", "关联票据号", "配送单号"] }] },
  { type: "meal_fee", label: "伙食费收支", dateField: "month", fields: [...COMMON,
    { key: "month", label: "月份", required: true, kind: "date", aliases: ["月份", "统计月份", "日期"] },
    { key: "income", label: "收入", kind: "number", aliases: ["收入", "伙食费收入"] },
    { key: "expense", label: "支出", required: true, kind: "number", aliases: ["支出", "伙食费支出"] },
    { key: "balance", label: "结余", kind: "number", aliases: ["结余"] },
    { key: "bill_no", label: "关联票据号", kind: "text", aliases: ["关联票据号", "票据号"] }] },
  { type: "diners", label: "校区用餐人数", dateField: "dine_date", fields: [...COMMON,
    { key: "dine_date", label: "日期", required: true, kind: "date", aliases: ["用餐日期", "日期"] },
    { key: "meal", label: "餐次", kind: "text", aliases: ["餐次"] },
    { key: "persons", label: "人次", required: true, kind: "number", aliases: ["用餐人数", "就餐人次", "人次", "人数"] }] },
  { type: "swill", label: "泔水", dateField: "record_date", fields: [...COMMON,
    { key: "record_date", label: "日期", required: true, kind: "date", aliases: ["收运日期", "回收日期", "日期"] },
    { key: "weight_kg", label: "重量（公斤）", required: true, kind: "number", aliases: ["重量", "泔水重量", "收运重量"] },
    { key: "collector", label: "回收方", kind: "text", aliases: ["回收方", "收运单位"] }] },
  { type: "purchase_filing", label: "进货报备", dateField: "arrive_date", fields: [...COMMON,
    { key: "arrive_date", label: "到货日期", required: true, kind: "date", aliases: ["到货日期", "进货日期", "报备日期"] },
    { key: "supplier", label: "供货主体", kind: "text", aliases: ["供货主体", "供应商名称", "配送单位名称"] },
    { key: "category", label: "品类", kind: "text", aliases: ["品类", "品名", "食材名称"] },
    { key: "quantity", label: "数量", kind: "text", aliases: ["数量"] },
    { key: "filing_no", label: "报备单号", kind: "text", aliases: ["报备单号", "报备编号"] },
    { key: "batch_no", label: "批次号 / 追溯码（单据自带时）", kind: "text", aliases: ["批次号", "追溯码"] }] },
  { type: "cert_tag", label: "合格证挂标", dateField: "issue_date", fields: [...COMMON.map((f) => (f.key === "license" ? { ...f, required: false } : f)),
    { key: "cert_no", label: "合格证编号", kind: "text", aliases: ["合格证编号"] },
    { key: "batch_no", label: "批次号", kind: "text", aliases: ["批次号", "追溯码"] },
    { key: "subject", label: "承诺主体", kind: "text", aliases: ["承诺主体", "生产主体"] },
    { key: "category", label: "品类", kind: "text", aliases: ["品类", "产品名称", "品名"] },
    { key: "issue_date", label: "开具日期", required: true, kind: "date", aliases: ["开具日期", "开证日期", "日期"] }] },
  { type: "znm_promise", label: "浙农码承诺证", dateField: "valid_from", fields: [...COMMON.map((f) => (f.key === "license" ? { ...f, required: false } : f)),
    { key: "subject", label: "承诺主体", kind: "text", aliases: ["承诺主体"] },
    { key: "category", label: "品类", kind: "text", aliases: ["承诺事项", "品类", "产品名称"] },
    { key: "valid_from", label: "有效期起", required: true, kind: "date", aliases: ["有效期起", "开始日期"] },
    { key: "valid_to", label: "有效期止", kind: "date", aliases: ["有效期止", "结束日期", "有效期"] },
    { key: "batch_no", label: "批次", kind: "text", aliases: ["批次", "批次号"] }] },
];

/** JY 食品经营许可证，或平台部分表里填的 18 位统一社会信用代码 */
export const LICENSE_RE = /^(JY\d{10,}|[0-9A-HJ-NPQRTUWXY]{18})$/i;
/** 平台导出里表示空值的写法 */
export const isBlank = (v: string | null | undefined) => !v || /^(空|null|NULL|无数据|-)$/.test(v.trim());

/** 按文件名猜城市 */
export function cityFromFileName(name: string): string | null {
  return Object.values(REGION_CODES).find((c) => name.includes(c.replace("市", ""))) ?? null;
}

/** 浙江省各地市行政区划代码前 4 位 */
export const REGION_CODES: Record<string, string> = {
  "3301": "杭州市", "3302": "宁波市", "3303": "温州市", "3304": "嘉兴市", "3305": "湖州市", "3306": "绍兴市",
  "3307": "金华市", "3308": "衢州市", "3309": "舟山市", "3310": "台州市", "3311": "丽水市",
};
export function regionFrom(raw: string | null | undefined): string | null {
  if (isBlank(raw)) return null;
  const v = raw!.trim();
  if (/^33\d{2}/.test(v)) return REGION_CODES[v.slice(0, 4)] ?? null;
  return v || null;
}

/** 抽检类文件按表头判断来源 */
export function inferCheckSource(headers: string[]): string | null {
  if (headers.some((h) => h.includes("抓拍"))) return "AI抓拍";
  if (headers.some((h) => h.includes("抽考"))) return "食安抽考";
  if (headers.some((h) => h.includes("抽检"))) return "监督抽检";
  return null;
}

/** 按表头猜测这份文件属于哪张表 */
export function inferTable(headers: string[]): TableType | null {
  const has = (s: string) => headers.some((h) => h.includes(s));
  if (has("合格证编号")) return "cert_tag";
  if (has("浙农码") || (has("承诺主体") && has("有效期"))) return "znm_promise";
  if (has("报备单号") || has("进货报备")) return "purchase_filing";
  if (has("收款方") || has("交易金额")) return "fund_flow";
  if (has("伙食费") || (has("收入") && has("支出"))) return "meal_fee";
  if (has("泔水") || has("收运重量")) return "swill";
  if (has("用餐人数") || has("就餐人次")) return "diners";
  if (has("留样时间")) return "retention";
  if (has("消毒起始时间") || has("空气消毒")) return "disinfection";
  if (has("预警温度") || has("预警时间")) return "temp_alert";
  if (has("配送单号") || has("送达日期")) return "invoice";
  if (has("浙食链") || (has("食品名称") && has("食品质量数量"))) return "trace";
  if (has("抓拍时间") || has("抽考时间") || has("抽检时间")) return "check";
  if (has("菜品名称") && has("日期")) return "menu";
  return null;
}

/** 数据状态为删除/作废/无效的行不导入 */
export const isDeletedStatus = (v: string | null | undefined) => !!v && /删除|作废|无效|停用/.test(v);

/** 把常见写法统一成 ISO 时间（默认东八区），支持 13 位/10 位时间戳 */
export function parseDateTime(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (/^\d{13}$/.test(t) || /^\d{10}$/.test(t)) {
    const ms = Number(t) * (t.length === 10 ? 1000 : 1);
    const d = new Date(ms + 8 * 3600_000).toISOString().slice(0, 19);
    return `${d}+08:00`;
  }
  const s = t.replace(/[年月]/g, "-").replace(/日/g, "").replace(/\//g, "-").replace("T", " ");
  const m = s.match(/^(\d{4})-?(\d{1,2})-?(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const p = (x: string | undefined, d = "00") => (x ?? d).padStart(2, "0");
  return `${m[1]}-${p(m[2])}-${p(m[3])}T${p(m[4])}:${p(m[5])}:${p(m[6])}+08:00`;
}
export const parseDate = (raw: string | null | undefined) => parseDateTime(raw)?.slice(0, 10) ?? null;
