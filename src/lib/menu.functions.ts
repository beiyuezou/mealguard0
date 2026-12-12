import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { feedbackSchema, menuItemsSchema, menuUploadSchema } from "./menu-schema";
import { summarizeFeedback } from "./nutrition";

/** 公开读取：菜单列表、选中的菜单和汇总后的反馈（不含账号信息） */
export const getStudentBoard = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ menuId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: list } = await supabaseAdmin.from("weekly_menus").select("id,canteen_name,week_start,is_sample").order("week_start", { ascending: false }).order("created_at", { ascending: false }).limit(30);
    const menus = (list ?? []).map((m) => ({ id: m.id, canteenName: m.canteen_name, weekStart: m.week_start, isSample: m.is_sample }));
    const picked = menus.find((m) => m.id === data.menuId) ?? menus[0];
    if (!picked) return { menus, menu: null, feedback: summarizeFeedback([]) };
    const [{ data: row }, { data: fb }] = await Promise.all([
      supabaseAdmin.from("weekly_menus").select("items").eq("id", picked.id).maybeSingle(),
      supabaseAdmin.from("menu_feedback").select("liked,disliked,wish,restrictions,hygiene,environment,variety,price,speed,freshness").eq("menu_id", picked.id).limit(5000),
    ]);
    const items = menuItemsSchema.safeParse(row?.items);
    return { menus, menu: { ...picked, items: items.success ? items.data : [] }, feedback: summarizeFeedback(fb ?? []) };
  });

/** 登录后可让 AI 识别菜单；只有审阅员可以发布给所有人 */
export const analyzeMenuText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => menuUploadSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { requireReviewer, audit } = await import("./review.server");
    if (data.publish) await requireReviewer(context.userId);
    const { classifyMenu } = await import("./menu.server");
    const result = await classifyMenu(data.text);
    if (!result.ok) return result;
    if (!data.publish) return { ok: true as const, items: result.items, id: null };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("weekly_menus")
      .insert({ canteen_name: data.canteenName, week_start: data.weekStart, raw_text: data.text, items: result.items as never, created_by: context.userId })
      .select("id")
      .single();
    if (error || !row) throw new Error("保存菜单失败");
    const actor = typeof context.claims["email"] === "string" ? context.claims["email"] : "未知账号";
    await audit(actor, "menu.publish", row.id, { canteen: data.canteenName, week: data.weekStart, dishes: result.items.length });
    return { ok: true as const, items: result.items, id: row.id as string | null };
  });

/** 登录后提交反馈；每个账号对每份菜单只保留一条 */
export const submitMenuFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => feedbackSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: menu } = await supabaseAdmin.from("weekly_menus").select("items").eq("id", data.menuId).maybeSingle();
    if (!menu) throw new Error("菜单不存在");
    const items = menuItemsSchema.safeParse(menu.items);
    const names = new Set((items.success ? items.data : []).map((i) => i.name));
    const liked = [...new Set(data.liked)].filter((n) => names.has(n));
    const disliked = [...new Set(data.disliked)].filter((n) => names.has(n) && !liked.includes(n));
    const { error } = await supabaseAdmin
      .from("menu_feedback")
      .upsert({ menu_id: data.menuId, user_id: context.userId, liked, disliked, wish: data.wish, restrictions: data.restrictions, ...data.ratings, updated_at: new Date().toISOString() }, { onConflict: "menu_id,user_id" });
    if (error) throw new Error("提交反馈失败");
    return { ok: true };
  });
