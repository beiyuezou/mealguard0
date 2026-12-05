import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Thresholds } from "./scoring";

export const getOverview = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ month: z.string().optional(), page: z.number().int().min(1).default(1), region: z.string().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { buildMonthReport, dataStatus } = await import("./report.server");
    const status = await dataStatus();
    const report = await buildMonthReport(data.month);
    if (!report) return { status, report: null };
    const all = report.items;
    const filtered = data.region ? all.filter((i) => i.canteen.region === data.region) : all;
    const sum = (f: (r: (typeof all)[number]["row"]) => number) => filtered.reduce((a, i) => a + f(i.row), 0);
    const timed = sum((r) => r.retention_timed);
    const openDays = sum((r) => r.open_days);
    const pageSize = 15;
    return {
      status,
      report: {
        month: report.month,
        months: report.months,
        cutoff: report.cutoff,
        regions: [...new Set(all.map((i) => i.canteen.region))].sort(),
        cards: {
          redCount: filtered.filter((i) => i.light === "red").length,
          total: filtered.length,
          retentionOk: timed > 0 ? sum((r) => r.retention_ok) / timed : null,
          invoiceCoverage: openDays > 0 ? Math.min(1, sum((r) => r.invoice_days) / openDays) : null,
          alerts: sum((r) => r.alert_count),
          unhandled: sum((r) => r.alert_unhandled),
        },
        page: data.page,
        pageCount: Math.max(1, Math.ceil(filtered.length / pageSize)),
        rows: filtered.slice((data.page - 1) * pageSize, data.page * pageSize).map((i) => ({
          license: i.canteen.license,
          name: i.canteen.name,
          region: i.canteen.region,
          score: i.score,
          light: i.light,
          issues: i.mainIssues.slice(0, 3),
        })),
      },
    };
  });

export const searchCanteens = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ q: z.string().max(60) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const q = data.q.trim().replace(/[%,()]/g, "");
    if (!q) return [];
    const { data: rows } = await supabaseAdmin
      .from("canteens")
      .select("license,name,region")
      .or(`license.ilike.%${q}%,name.ilike.%${q}%`)
      .limit(10);
    return rows ?? [];
  });

export const getProfile = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ license: z.string().max(40), month: z.string().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { buildMonthReport, attentionFor, parentSummary, dataNotes, dataStatus } = await import("./report.server");
    const report = await buildMonthReport(data.month);
    const item = report?.items.find((i) => i.canteen.license === data.license);
    const status = await dataStatus();
    if (!report || !item) return { found: false as const, months: report?.months ?? [], month: report?.month ?? null };
    return {
      found: true as const,
      months: report.months,
      month: report.month,
      cutoff: report.cutoff,
      sample: item.canteen.is_sample,
      sampleOnly: status.sampleOnly,
      canteen: item.canteen,
      light: item.light,
      score: item.score,
      results: item.results,
      attention: attentionFor(item),
      parent: parentSummary(item),
      notes: dataNotes(item),
      alertUnhandled: item.row.alert_unhandled,
      alertAvg: item.row.alert_avg_min == null ? null : Number(item.row.alert_avg_min),
      topSupplier: item.row.top_supplier,
      checks: { count: item.row.check_count, failed: item.row.check_failed },
    };
  });

export const getSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { getThresholds } = await import("./report.server");
  return getThresholds();
});

const thresholdsSchema = z.object({
  retentionHours: z.number().min(1).max(240),
  redCoverage: z.number().min(0).max(1),
  quartile: z.number().min(0.05).max(0.5),
  declineMonths: z.number().int().min(1).max(6),
  minDrop: z.number().min(0).max(0.5),
  redPoints: z.number().min(0).max(100),
  yellowPoints: z.number().min(0).max(100),
  cap: z.number().min(1).max(1000),
});

export const saveSettings = createServerFn({ method: "POST" })
  .inputValidator((d) => thresholdsSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getThresholds } = await import("./report.server");
    const before = await getThresholds();
    const t: Thresholds = data;
    const { error } = await supabaseAdmin.from("app_settings").update({ thresholds: t, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("保存失败");
    if (before.retentionHours !== t.retentionHours) {
      await supabaseAdmin.rpc("recompute_metrics_hours", { p_hours: t.retentionHours });
    }
    return { ok: true };
  });
