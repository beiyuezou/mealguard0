import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Thresholds } from "./scoring";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const actorOf = (claims: Record<string, unknown>) => (typeof claims["email"] === "string" ? (claims["email"] as string) : "未知账号");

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
    const { buildMonthReport, attentionFor, parentSummary, dataNotes, dataStatus, buildReconcile } = await import("./report.server");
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
      recon: (await buildReconcile(report.month, item.canteen.license)).items.get(item.canteen.license) ?? [],
      review: await (async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: f } = await supabaseAdmin.from("review_flags").select("reviewed").eq("license", item.canteen.license).eq("month", report.month).maybeSingle();
        return { reviewed: f?.reviewed ?? false, conclusion: null as string | null };
      })(),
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
  gapRate: z.number().min(0).max(1),
  perCapitaQuartile: z.number().min(0.05).max(0.5),
});

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => thresholdsSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer, audit } = await import("./review.server");
    await requireReviewer(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getThresholds } = await import("./report.server");
    const before = await getThresholds();
    const t: Thresholds = data;
    const { error } = await supabaseAdmin.from("app_settings").update({ thresholds: t, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error("保存失败");
    await audit(actorOf(context.claims as Record<string, unknown>), "修改阈值", "app_settings", { before, after: t });
    if (before.retentionHours !== t.retentionHours) {
      await supabaseAdmin.rpc("recompute_metrics_hours", { p_hours: t.retentionHours });
    }
    return { ok: true };
  });

export const getRegulatorBoard = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ month: z.string().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { buildMonthReport, buildReconcile, dataStatus, getThresholds } = await import("./report.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const report = await buildMonthReport(data.month);
    const status = await dataStatus();
    const t = await getThresholds();
    if (!report) return { report: null, status, thresholds: t };
    const { cover, items } = await buildReconcile(report.month);
    const { data: flags } = await supabaseAdmin.from("review_flags").select("license,reviewed").eq("month", report.month);
    const flagMap = new Map((flags ?? []).map((f) => [f.license, f]));
    const rows = report.items.map((i) => {
      const rules = items.get(i.canteen.license) ?? [];
      const money = rules.find((r) => r.key === "money");
      const flag = flagMap.get(i.canteen.license);
      return {
        license: i.canteen.license, name: i.canteen.name, region: i.canteen.region, sample: i.canteen.is_sample,
        score: i.score, light: i.light, gapRate: money?.status === "gray" ? null : (money?.value ?? null),
        rules: rules.map((r) => ({ key: r.key, title: r.title, status: r.status, display: r.display, finding: r.finding, who: r.who, what: r.what })),
        flagCount: rules.filter((r) => r.status === "flag").length,
        reviewed: flag?.reviewed ?? false, note: null as string | null, conclusion: null as string | null, reviewer: null as string | null,
      };
    });
    // 排序：未人工核的在前；按差值率降序，再按异常条数、风险分
    rows.sort((a, b) => Number(a.reviewed) - Number(b.reviewed) || (b.gapRate ?? -1) - (a.gapRate ?? -1) || b.flagCount - a.flagCount || b.score - a.score);
    const dist = (["money", "spend", "batch"] as const).map((k) => ({ key: k, flagged: rows.filter((r) => r.rules.find((x) => x.key === k)?.status === "flag").length, judged: rows.filter((r) => { const x = r.rules.find((y) => y.key === k); return x && x.status !== "gray"; }).length }));
    const tr = report.items.reduce((a, i) => ({ f: a.f + Number(i.row.filings ?? 0), m: a.m + Number(i.row.filings_matched ?? 0) }), { f: 0, m: 0 });
    return {
      status, thresholds: t, cover,
      report: { month: report.month, months: report.months, cutoff: report.cutoff, rows, dist, traceRate: tr.f > 0 ? tr.m / tr.f : null },
    };
  });

export const setReviewFlag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ license: z.string().max(40), month: z.string().regex(/^\d{4}-\d{2}-01$/), reviewed: z.boolean(), conclusion: z.enum(["属实线索", "数据问题", "已排除"]).optional(), note: z.string().max(200).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer, audit } = await import("./review.server");
    await requireReviewer(context.userId);
    const actor = actorOf(context.claims as Record<string, unknown>);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("review_flags").upsert({ license: data.license, month: data.month, reviewed: data.reviewed, conclusion: data.reviewed ? (data.conclusion ?? null) : null, reviewer: data.reviewed ? actor : null, note: data.note ?? null, updated_at: new Date().toISOString() });
    if (error) throw new Error("保存失败");
    await audit(actor, data.reviewed ? `人工复核：${data.conclusion ?? "已核"}` : "撤销人工复核", `${data.license} ${data.month}`);
    return { ok: true };
  });

// 复核结论、备注和审阅人只给审阅员看
export const getReviewFlags = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ month: z.string().regex(/^\d{4}-\d{2}-01$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer } = await import("./review.server");
    await requireReviewer(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: flags } = await supabaseAdmin.from("review_flags").select("license,note,conclusion,reviewer").eq("month", data.month);
    return flags ?? [];
  });

export const getCanteenGraph = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ license: z.string().max(40), month: z.string().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { canteenGraph } = await import("./report.server");
    return canteenGraph(data.license, data.month);
  });
