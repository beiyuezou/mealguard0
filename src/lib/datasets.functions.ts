import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const actorOf = (claims: Record<string, unknown>) => (typeof claims["email"] === "string" ? (claims["email"] as string) : "未知账号");
async function gate(userId: string) {
  const { requireReviewer } = await import("./review.server");
  await requireReviewer(userId);
}

export type ImportReport = { rows: number; linked: number; linkRate: number; dateFrom: string | null; dateTo: string | null; fields: { field: string; column: string; nullRate: number }[] };

const tableType = z.enum(["retention", "invoice", "temp_alert", "disinfection", "trace", "menu", "check", "fund_flow", "meal_fee", "diners", "swill", "purchase_filing", "cert_tag", "znm_promise"]);

export const listDatasets = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("datasets").select("id,table_type,file_name,is_sample,status,row_count,created_at,source_platform,source_name,downloaded_on,review_status,report").order("created_at", { ascending: false }).limit(100);
  // 公开列表不含字段映射和审阅人账号
  return (data ?? []).map((d) => ({ ...d, report: d.report as unknown as ImportReport | null }));
});

export const createDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ tableType, fileName: z.string().max(200), mapping: z.record(z.string(), z.string()), sourceName: z.string().max(200).optional(), downloadedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await gate(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("datasets")
      .insert({ table_type: data.tableType, file_name: data.fileName, mapping: data.mapping, source_name: data.sourceName ?? data.fileName, downloaded_on: data.downloadedOn ?? null, review_status: "pending" })
      .select("id")
      .single();
    if (error || !row) throw new Error("创建导入任务失败");
    return { id: row.id };
  });

export const insertBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      datasetId: z.string().uuid(),
      tableType,
      rows: z.array(z.record(z.string(), z.string().nullable())).max(2000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await gate(context.userId);
    const { insertRows } = await import("./import.server");
    return insertRows(data.datasetId, data.tableType, data.rows);
  });

export const finalizeDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ datasetId: z.string().uuid(), rowCount: z.number().int(), report: z.record(z.string(), z.unknown()) }).parse(d))
  .handler(async ({ data, context }) => {
    await gate(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("datasets")
      .update({ status: "done", row_count: data.rowCount, report: data.report as never })
      .eq("id", data.datasetId);
    if (error) throw new Error("保存导入报告失败");
    const { audit } = await import("./review.server");
    await audit(actorOf(context.claims as Record<string, unknown>), "导入数据集（待审阅）", data.datasetId, { rows: data.rowCount });
    return { ok: true };
  });

export const deleteDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await gate(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getThresholds } = await import("./report.server");
    const { error } = await supabaseAdmin.from("datasets").delete().eq("id", data.id);
    if (error) throw new Error("删除失败");
    const t = await getThresholds();
    await supabaseAdmin.rpc("recompute_metrics_hours", { p_hours: t.retentionHours });
    const { audit } = await import("./review.server");
    await audit(actorOf(context.claims as Record<string, unknown>), "删除数据集", data.id);
    return { ok: true };
  });
