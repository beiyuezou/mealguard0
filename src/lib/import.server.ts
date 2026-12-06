import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptText } from "./crypto.server";
import { LICENSE_RE, isDeletedStatus, parseDate, parseDateTime, regionFrom, type TableType } from "./schema";

type Raw = Record<string, string | null>;
// 个人信息最小化：手机号、身份证号一律在入库前去掉
const scrub = (v: string) => v.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, "[已隐藏]").replace(/(?<!\d)\d{17}[\dXx](?!\d)/g, "[已隐藏]");
const txt = (v: string | null | undefined) => (v && v.trim() ? scrub(v.trim().slice(0, 500)) : null);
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
  let mapped = rows.map((r): Raw => ({ ...r, license: txt(r["license"])?.toUpperCase() ?? null }));
  // 资金流水不带许可证号时，按票据号回连索票索证的配送单号
  if (type === "fund_flow") {
    const bills = [...new Set(mapped.filter((r) => !r["license"] && txt(r["bill_no"])).map((r) => txt(r["bill_no"]) ?? ""))].slice(0, 5000);
    const link = new Map<string, string>();
    for (let i = 0; i < bills.length; i += 500) {
      const { data } = await supabaseAdmin.from("rec_invoice").select("order_no,license").in("order_no", bills.slice(i, i + 500));
      for (const d of data ?? []) if (d.order_no) link.set(d.order_no, d.license);
    }
    mapped = mapped.map((r) => (r["license"] ? r : { ...r, license: link.get(txt(r["bill_no"]) ?? "") ?? null }));
  }
  // 农侧表：许可证号可缺
  if (type === "cert_tag" || type === "znm_promise") {
    const ok = mapped.filter((r) => !isDeletedStatus(r["status"])).map((r): Raw => ({ ...r, license: r["license"] && LICENSE_RE.test(r["license"]) ? r["license"] : null }));
    const { error } = type === "cert_tag"
      ? await supabaseAdmin.from("rec_cert_tag").insert(ok.map((r) => ({ dataset_id: datasetId, license: r["license"] ?? null, cert_no: txt(r["cert_no"]), batch_no: txt(r["batch_no"]), subject: txt(r["subject"]), category: txt(r["category"]), issue_date: parseDate(r["issue_date"]) })))
      : await supabaseAdmin.from("rec_znm_promise").insert(ok.map((r) => ({ dataset_id: datasetId, license: r["license"] ?? null, subject: txt(r["subject"]), category: txt(r["category"]), valid_from: parseDate(r["valid_from"]), valid_to: parseDate(r["valid_to"]), batch_no: txt(r["batch_no"]) })));
    if (error) throw new Error("写入记录失败");
    return { inserted: ok.length, skipped: rows.length - ok.length };
  }
  const valid = mapped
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
      ({ error } = await supabaseAdmin.from("rec_invoice").insert(valid.map((r) => ({ ...base(r), delivered_on: parseDate(r["delivered_on"]), order_no: txt(r["order_no"]), supplier: txt(r["supplier"]), product: txt(r["product"]), amount: num(r["amount"]) }))));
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
    case "fund_flow":
      // 付款方、票据号加密存储；收款方是供应商单位名，需与索票索证比对，明文保存
      ({ error } = await supabaseAdmin.from("rec_fund_flow").insert(await Promise.all(valid.map(async (r) => ({ ...base(r), pay_date: parseDate(r["pay_date"]), payer: await encryptText(txt(r["payer"])), payee: txt(r["payee"]), amount: num(r["amount"]), summary: txt(r["summary"]), bill_no: await encryptText(txt(r["bill_no"])) })))));
      break;
    case "meal_fee":
      ({ error } = await supabaseAdmin.from("rec_meal_fee").insert(await Promise.all(valid.map(async (r) => ({ ...base(r), month: parseDate(r["month"]) ?? parseDate(`${r["month"] ?? ""}-01`), income: num(r["income"]), expense: num(r["expense"]), balance: num(r["balance"]), bill_no: await encryptText(txt(r["bill_no"])) })))));
      break;
    case "diners":
      ({ error } = await supabaseAdmin.from("rec_diners").insert(valid.map((r) => ({ ...base(r), dine_date: parseDate(r["dine_date"]), meal: txt(r["meal"]), persons: num(r["persons"]) }))));
      break;
    case "swill":
      ({ error } = await supabaseAdmin.from("rec_swill").insert(valid.map((r) => ({ ...base(r), record_date: parseDate(r["record_date"]), weight_kg: num(r["weight_kg"]), collector: txt(r["collector"]) }))));
      break;
    case "purchase_filing":
      ({ error } = await supabaseAdmin.from("rec_purchase_filing").insert(valid.map((r) => ({ ...base(r), arrive_date: parseDate(r["arrive_date"]), supplier: txt(r["supplier"]), category: txt(r["category"]), quantity: txt(r["quantity"]), filing_no: txt(r["filing_no"]), batch_no: txt(r["batch_no"]) }))));
      break;
  }
  if (error) throw new Error("写入记录失败");
  return { inserted: valid.length, skipped: rows.length - valid.length };
}
