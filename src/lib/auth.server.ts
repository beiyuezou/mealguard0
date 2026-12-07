import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** 从 Authorization: Bearer 头取出已登录用户 ID；无效或未登录返回 null */
export async function userIdFromRequest(request: Request): Promise<string | null> {
  const h = request.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer ")) return null;
  const token = h.slice(7);
  if (token.split(".").length !== 3) return null;
  const { data, error } = await supabaseAdmin.auth.getClaims(token);
  const sub = data?.claims?.sub;
  return !error && typeof sub === "string" ? sub : null;
}
