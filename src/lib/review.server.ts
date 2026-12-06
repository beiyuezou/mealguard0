import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type Roles = { admin: boolean; reviewer: boolean };

export async function rolesOf(userId: string): Promise<Roles> {
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  const set = new Set((data ?? []).map((r) => r.role));
  return { admin: set.has("admin"), reviewer: set.has("reviewer") || set.has("admin") };
}

export async function requireReviewer(userId: string, admin = false) {
  const r = await rolesOf(userId);
  if (admin ? !r.admin : !r.reviewer) throw new Error(admin ? "需要管理员权限" : "需要审阅员权限，请先登录审阅员账号");
  return r;
}

export async function audit(actor: string | null, action: string, target?: string | null, detail?: Record<string, unknown>) {
  await supabaseAdmin.from("audit_log").insert({ actor, action, target: target ?? null, detail: (detail ?? null) as never });
}
