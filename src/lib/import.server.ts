import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { LICENSE_RE, isDeletedStatus, parseDate, parseDateTime, regionFrom, type TableType } from "./schema";

type Raw = Record<string, string | null>;
const txt = (v: string | null | undefined) => (v && v.trim() ? v.trim().slice(0, 500) : null);
const num = (v: string | null | undefined) => {
  const n = v ? Number(v.replace(/[^\d.-]/g, "")) : NaN;
  return Number.isFinite(n) ? n : null;
};
const handled = (v: string | null) => (v == null ? null : /未|待/.test(v) ? false : /已|完成|处置|处理/.test(v));
const passed = (v: string | null) => (v == null || /不判定|未检验/.test(v) && !/不合格/.test(v) && !/抽检合格/.test(v) ? null : /不合格|问题|异常|违规/.test(v) ? false : /合格|正常|通过|无/.test(v) ? true : null);

function minutesBetween(a: string | null | undefined, b: string | null | undefined): number | null {
  const x = parseDateTime(a), y = parseDateTime(b);
  if (!x || !y) return null;
  const m = (Date.parse(y) - Date.parse(x)) / 60000;
  return Number.isFinite(m) && m >= 0 ? Math.round(m) : null;
}

export async function insertRows(datasetId: string, type: TableType, rows: Raw[]) {
  const valid = rows
    .map((r): Raw => ({ ...r, license: txt(r["license"])?.toUpperCase() ?? null }))
    .filter((r): r is Raw & { license: string } => !!r["license"] && LICENSE_RE.test(r["license"]) && !isDeletedStatus(r["status"]));

  // 登记食堂（已有的不覆盖名称）
  const canteens = new Map<string, { license: string; name: string; region: string }>();
  for (const r of valid) {
    if (!canteens.has(r.license))
      canteens.set(r.license, { license: r.license, name: txt(r["canteen_name"]) ?? r.license, region: regionFrom(r["region"]) ?? "未知地区" });
  }
  if (canteens.size) {
    const { error } = await supabaseAdmin.from("canteens").upsert([...canteens.values()], { onConflict: "license", ignoreDuplicates: true });
    if (error) throw new Error("登记食堂失败");
  }
  const base = (r: Raw & { license: string }) => ({ dataset_id: datasetId, license: r.license });
  let error: unknown = null;
  switch (type) {
    case "retention":
      ({ error } = await supabaseAdmin.from("rec_retention").insert(valid.map((r) => ({ ...base(r), sample_at: parseDateTime(r["sample_at"]), destroy_at: parseDateTime(r["destroy_at"]), meal: txt(r["meal"]), dish: txt(r["dish"]) }))));
      break;
    case "invoice":
      ({ error } = await supabaseAdmin.from("rec_invoice").insert(valid.map((r) => ({ ...base(r), delivered_on: parseDate(r["delivered_on"]), order_no: txt(r["order_no"]), supplier: txt(r["supplier"]), product: txt(r["product"]) }))));
      break;
    case "temp_alert":
      ({ error } = await supabaseAdmin.from("rec_temp_alert").insert(valid.map((r) => ({ ...base(r), alert_at: parseDateTime(r["alert_at"]), reading: [txt(r["reading"]) && `${txt(r["reading"])}℃`, txt(r["humidity"]) && `${txt(r["humidity"])}%`].filter(Boolean).join(" / ") || null, handling: txt(r["handling"]), handled: handled(txt(r["handling"])), duration_min: num(r["duration_min"]) }))));
      break;
    case "disinfection":
      ({ error } = await supabaseAdmin.from("rec_disinfection").insert(valid.map((r) => ({ ...base(r), start_at: parseDateTime(r["start_at"]), duration_min: minutesBetween(r["start_at"], r["end_at"]) ?? num(r["duration_min"]) }))));
      break;
    case "trace":
      ({ error } = await supabaseAdmin.from("rec_trace").insert(valid.map((r) => ({ ...base(r), record_date: parseDate(r["record_date"]), food_name: txt(r["food_name"]), quantity: txt(r["quantity"]) }))));
      break;
    case "menu":
      ({ error } = await supabaseAdmin.from("rec_menu").insert(valid.map((r) => ({ ...base(r), menu_date: parseDate(r["menu_date"]), meal: txt(r["meal"]), dish: txt(r["dish"]) }))));
      break;
    case "check":
      ({ error } = await supabaseAdmin.from("rec_check").insert(valid.map((r) => ({ ...base(r), check_date: parseDate(r["check_date"]), source: txt(r["source"]), result: txt(r["result"]), passed: txt(r["source"]) === "AI抓拍" ? false : passed(txt(r["result"])) }))));
      break;
  }
  if (error) throw new Error("写入记录失败");
  return { inserted: valid.length, skipped: rows.length - valid.length };
}
