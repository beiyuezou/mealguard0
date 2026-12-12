import { ALLERGENS, COOKING, GROUPS, MEALS, type MenuItem } from "./nutrition";
import { menuItemsSchema } from "./menu-schema";

export type ClassifyResult = { ok: true; items: MenuItem[] } | { ok: false; error: "credits" | "busy" | "empty" | "failed" };

const INSTRUCTIONS = `你是学校食堂菜单的结构化助手。把用户给出的一周菜单文本（可能是 CSV、表格或自由文本）拆成逐个菜品，并给每个菜品打标签。只做识别和分类，不要打分、不要估算数字、不要给建议。
规则：
- day：周一=1 … 周日=7；文本没写星期时按出现顺序从 1 开始。
- meal：breakfast / lunch / dinner / snack；没写默认 lunch。
- name：保持原文菜名，不翻译、不改写。
- groups：该菜的主要食物类别，1–2 个：staple（米面杂粮薯类主食）、protein（肉、禽、鱼虾、蛋）、vegetable（蔬菜、菌藻）、dairy_soy（奶类、豆制品）、fruit（水果）、other（其余，如清汤、调味品）。
- cooking：fried 仅指油炸 / 炸制（炸鸡排、炸薯条、酥肉等），炒是 stir_fried，蒸 steamed，煮或汤 boiled，红烧 / 炖 / 焖 braised，凉拌 cold，烤 baked，其余 other。
- processed：火腿、香肠、培根、午餐肉、肉丸、鸡块、鱼豆腐等深加工肉制品为 true。
- sugary：含糖饮料、甜点、糖水为 true。
- spicy：明显辛辣为 true。cilantro：含香菜为 true。
- allergens：菜品明显含有的过敏原，取自 nuts（坚果、花生）、seafood（鱼虾蟹贝）、milk（奶及奶制品）、egg（蛋类）。
忽略日期、价格、人名等非菜品内容。文本里没有菜品时返回空数组。`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "meal", "name", "groups", "cooking", "processed", "sugary", "spicy", "cilantro", "allergens"],
        properties: {
          day: { type: "integer" },
          meal: { type: "string", enum: [...MEALS] },
          name: { type: "string" },
          groups: { type: "array", items: { type: "string", enum: [...GROUPS] } },
          cooking: { type: "string", enum: [...COOKING] },
          processed: { type: "boolean" },
          sugary: { type: "boolean" },
          spicy: { type: "boolean" },
          cilantro: { type: "boolean" },
          allergens: { type: "array", items: { type: "string", enum: [...ALLERGENS] } },
        },
      },
    },
  },
};

/** AI 只负责把菜单文本识别成带标签的菜品；评分与建议由 nutrition.ts 计算 */
export async function classifyMenu(text: string): Promise<ClassifyResult> {
  const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
  try {
    const s = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: INSTRUCTIONS,
      input: [{ role: "user", content: text }],
      text: { format: { type: "json_schema", name: "weekly_menu", schema: SCHEMA, strict: true } },
    });
    let out = "";
    for await (const ev of s) if (ev.type === "response.output_text.delta") out += ev.delta;
    const raw: unknown = JSON.parse(out);
    const list = raw && typeof raw === "object" && "items" in raw && Array.isArray(raw.items) ? raw.items.slice(0, 150) : [];
    const parsed = menuItemsSchema.safeParse(list);
    if (!parsed.success) return { ok: false, error: "failed" };
    return parsed.data.length ? { ok: true, items: parsed.data } : { ok: false, error: "empty" };
  } catch (e) {
    console.error(e instanceof GatewayError ? { code: e.code, status: e.httpStatus, ids: e.ids } : e);
    if (e instanceof GatewayError && e.httpStatus === 402) return { ok: false, error: "credits" };
    if (e instanceof GatewayError && e.httpStatus === 429) return { ok: false, error: "busy" };
    return { ok: false, error: "failed" };
  }
}
