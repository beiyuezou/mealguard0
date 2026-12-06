import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const actorOf = (claims: Record<string, unknown>) => (typeof claims["email"] === "string" ? (claims["email"] as string) : "未知账号");

export const getMyRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { rolesOf } = await import("./review.server");
    return { email: actorOf(context.claims as Record<string, unknown>), ...(await rolesOf(context.userId)) };
  });

export const getReviewQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireReviewer } = await import("./review.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { decryptText, mask } = await import("./crypto.server");
    const roles = await requireReviewer(context.userId);
    const [ds, cs, logs] = await Promise.all([
      supabaseAdmin.from("datasets").select("id,table_type,file_name,source_platform,source_name,downloaded_on,row_count,report,review_status,reviewed_by,reviewed_at,created_at").eq("status", "done").order("created_at", { ascending: false }).limit(50),
      supabaseAdmin.from("corrections").select("*").order("created_at", { ascending: false }).limit(50),
      supabaseAdmin.from("audit_log").select("at,actor,action,target").order("at", { ascending: false }).limit(50),
    ]);
    const corrections = await Promise.all((cs.data ?? []).map(async (c) => ({ id: c.id, created_at: c.created_at, license: c.license, month: c.month, content: c.content, status: c.status, resolution: c.resolution, reviewer: c.reviewer, contact: mask(await decryptText(c.contact_enc).catch(() => null)) })));
    return { roles, datasets: (ds.data ?? []).map((d) => ({ ...d, report: d.report as { linkRate?: number; dateFrom?: string | null; dateTo?: string | null } | null })), corrections, logs: logs.data ?? [] };
  });

export const reviewDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), decision: z.enum(["approved", "rejected"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer, audit } = await import("./review.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getThresholds } = await import("./report.server");
    await requireReviewer(context.userId);
    const actor = actorOf(context.claims as Record<string, unknown>);
    const { error } = await supabaseAdmin.from("datasets").update({ review_status: data.decision, reviewed_by: actor, reviewed_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("保存审阅结果失败");
    const t = await getThresholds();
    const r = await supabaseAdmin.rpc("recompute_metrics_hours", { p_hours: t.retentionHours });
    if (r.error) throw new Error("重新计算体检指标失败");
    await audit(actor, data.decision === "approved" ? "数据集审阅通过" : "数据集审阅驳回", data.id);
    return { ok: true };
  });

export const submitCorrection = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ license: z.string().max(40).optional(), month: z.string().regex(/^\d{4}-\d{2}-01$/).optional(), content: z.string().trim().min(5).max(1000), contact: z.string().trim().max(100).optional() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { encryptText } = await import("./crypto.server");
    const { redact } = await import("./agent.server");
    const { error } = await supabaseAdmin.from("corrections").insert({ license: data.license ?? null, month: data.month ?? null, content: redact(data.content), contact_enc: await encryptText(data.contact ?? null) });
    if (error) throw new Error("提交失败，请稍后再试");
    return { ok: true };
  });

export const resolveCorrection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), status: z.enum(["accepted", "rejected"]), resolution: z.string().trim().min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer, audit } = await import("./review.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await requireReviewer(context.userId);
    const actor = actorOf(context.claims as Record<string, unknown>);
    const { error } = await supabaseAdmin.from("corrections").update({ status: data.status, resolution: data.resolution, reviewer: actor, resolved_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("保存失败");
    await audit(actor, "处理纠错申诉", data.id, { status: data.status });
    return { ok: true };
  });

export const grantReviewer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer, audit } = await import("./review.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await requireReviewer(context.userId, true);
    const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw new Error("读取账号失败");
    const u = list.users.find((x) => x.email?.toLowerCase() === data.email.toLowerCase());
    if (!u) return { ok: false as const, message: "该邮箱还没有注册，请对方先注册" };
    await supabaseAdmin.from("user_roles").upsert({ user_id: u.id, role: "reviewer" }, { onConflict: "user_id,role", ignoreDuplicates: true });
    await audit(actorOf(context.claims as Record<string, unknown>), "授予审阅员", data.email);
    return { ok: true as const, message: "已授予审阅员权限" };
  });
