import { describe, expect, it } from "vitest";
import { analyzeMenu, summarizeFeedback, type MenuItem } from "@/lib/nutrition";

const dish = (day: number, name: string, over: Partial<MenuItem> = {}): MenuItem => ({ day, meal: "lunch", name, groups: ["protein"], cooking: "stir_fried", processed: false, sugary: false, spicy: false, cilantro: false, allergens: [], ...over });
const rice = (day: number) => dish(day, "米饭", { groups: ["staple"], cooking: "steamed" });
const veg = (day: number) => dish(day, "青菜", { groups: ["vegetable"] });

describe("analyzeMenu", () => {
  it("flags fried dishes on consecutive days", () => {
    const a = analyzeMenu([rice(1), veg(1), rice(2), veg(2), dish(2, "炸鸡排", { cooking: "fried" }), rice(3), veg(3), dish(3, "炸肉柳", { cooking: "fried" })]);
    expect(a.friedStreak).toBe(2);
    expect(a.warnings.some((w) => w.kind === "fried" && w.level === "red" && w.text.zh.includes("周二、周三"))).toBe(true);
  });

  it("does not call two fried days with a gap consecutive", () => {
    const a = analyzeMenu([dish(1, "炸鸡排", { cooking: "fried" }), veg(1), veg(2), dish(3, "炸鱼", { cooking: "fried" }), veg(3)]);
    expect(a.friedStreak).toBe(1);
  });

  it("warns when processed meat exceeds once a week", () => {
    const a = analyzeMenu([dish(1, "火腿肠", { processed: true }), veg(1), dish(2, "培根", { processed: true }), veg(2)]);
    expect(a.processedCount).toBe(2);
    expect(a.warnings.some((w) => w.kind === "processed")).toBe(true);
  });

  it("suggests greens and soy for dinner after a meat-heavy lunch", () => {
    const a = analyzeMenu([rice(1), dish(1, "红烧肉"), dish(1, "鸡腿"), veg(1)]);
    expect(a.days[0]?.dinner[0]?.zh).toBe("今天学校午餐肉类偏多，建议今晚家庭晚餐增加绿叶菜与豆制品。");
  });

  it("gives a full score to a balanced week and lists allergen dishes", () => {
    const day = (d: number) => [rice(d), dish(d, "清蒸鱼", { cooking: "steamed", allergens: ["seafood"] }), veg(d), veg(d), veg(d), dish(d, "豆腐", { groups: ["dairy_soy"] }), dish(d, "苹果", { groups: ["fruit"], cooking: "other" })];
    const a = analyzeMenu([1, 2, 3, 4, 5].flatMap(day));
    expect(a.score).toBe(100);
    expect(a.warnings).toEqual([]);
    expect(a.allergenDishes).toHaveLength(5);
  });
});

describe("summarizeFeedback", () => {
  it("ranks dishes, counts restrictions and averages ratings", () => {
    const base = { wish: "", hygiene: 4, environment: 4, variety: 4, price: 4, speed: 4, freshness: 4 };
    const s = summarizeFeedback([
      { ...base, liked: ["番茄炒蛋"], disliked: ["炸鸡排"], restrictions: ["nuts", "spicy"] },
      { ...base, hygiene: 5, liked: ["番茄炒蛋", "米饭"], disliked: [], restrictions: ["nuts"], wish: "饺子" },
    ]);
    expect(s.liked[0]).toEqual({ name: "番茄炒蛋", count: 2 });
    expect(s.restrictions.find((r) => r.key === "nuts")?.count).toBe(2);
    expect(s.ratings.find((r) => r.key === "hygiene")?.avg).toBe(4.5);
    expect(s.wishes).toEqual([{ name: "饺子", count: 1 }]);
  });
});
