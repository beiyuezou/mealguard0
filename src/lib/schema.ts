// 各张表的标准字段（导入时把 CSV 列对应到这些字段）
export type TableType = "retention" | "invoice" | "temp_alert" | "disinfection" | "trace" | "menu" | "check";
export type FieldDef = { key: string; label: string; required?: boolean; kind: "text" | "datetime" | "date" | "number" };

const COMMON: FieldDef[] = [
  { key: "license", label: "食品经营许可证编号", required: true, kind: "text" },
  { key: "canteen_name", label: "食堂名称", kind: "text" },
  { key: "region", label: "地区（市/区县）", kind: "text" },
];

export const TABLES: { type: TableType; label: string; dateField: string; fields: FieldDef[] }[] = [
  { type: "retention", label: "校园食堂食品留样记录", dateField: "sample_at", fields: [...COMMON,
    { key: "sample_at", label: "留样时间", required: true, kind: "datetime" },
    { key: "destroy_at", label: "销样时间", kind: "datetime" },
    { key: "meal", label: "餐次", kind: "text" },
    { key: "dish", label: "菜品", kind: "text" }] },
  { type: "invoice", label: "校园食堂索票索证记录", dateField: "delivered_on", fields: [...COMMON,
    { key: "delivered_on", label: "送达日期", required: true, kind: "date" },
    { key: "order_no", label: "配送单号", kind: "text" },
    { key: "supplier", label: "供货主体", kind: "text" },
    { key: "product", label: "品名", kind: "text" }] },
  { type: "temp_alert", label: "校园食堂后厨温湿度预警", dateField: "alert_at", fields: [...COMMON,
    { key: "alert_at", label: "预警时间", required: true, kind: "datetime" },
    { key: "reading", label: "读数", kind: "text" },
    { key: "handling", label: "处置情况", kind: "text" },
    { key: "duration_min", label: "持续时长（分钟）", kind: "number" }] },
  { type: "disinfection", label: "校园食堂空气消毒", dateField: "start_at", fields: [...COMMON,
    { key: "start_at", label: "消毒时段（开始时间）", required: true, kind: "datetime" },
    { key: "duration_min", label: "时长（分钟）", kind: "number" }] },
  { type: "trace", label: "校园食堂食材溯源（浙食链）", dateField: "record_date", fields: [...COMMON,
    { key: "record_date", label: "日期", required: true, kind: "date" },
    { key: "food_name", label: "食品名称", kind: "text" },
    { key: "quantity", label: "数量", kind: "text" }] },
  { type: "menu", label: "校园食堂每周食谱", dateField: "menu_date", fields: [...COMMON,
    { key: "menu_date", label: "日期", required: true, kind: "date" },
    { key: "meal", label: "餐次", kind: "text" },
    { key: "dish", label: "菜品", kind: "text" }] },
  { type: "check", label: "AI 抓拍 / 食安抽考 / 监督抽检", dateField: "check_date", fields: [...COMMON,
    { key: "check_date", label: "日期", required: true, kind: "date" },
    { key: "source", label: "来源（抓拍/抽考/抽检）", kind: "text" },
    { key: "result", label: "结果", kind: "text" }] },
];

export const LICENSE_RE = /^JY\d{10,}$/i;

/** 把常见写法统一成 ISO 时间（默认东八区） */
export function parseDateTime(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().replace(/[年月]/g, "-").replace(/日/g, "").replace(/\//g, "-").replace("T", " ");
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const p = (x: string | undefined, d = "00") => (x ?? d).padStart(2, "0");
  return `${m[1]}-${p(m[2])}-${p(m[3])}T${p(m[4])}:${p(m[5])}:${p(m[6])}+08:00`;
}
export const parseDate = (raw: string | null | undefined) => parseDateTime(raw)?.slice(0, 10) ?? null;
