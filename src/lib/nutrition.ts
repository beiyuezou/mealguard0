/** 学生食谱：菜品标签由 AI 识别，所有评分、占比、预警和建议都在这里按固定规则计算（纯函数）。 */

export const GROUPS = ["staple", "protein", "vegetable", "dairy_soy", "fruit", "other"] as const;
export const COOKING = ["fried", "stir_fried", "steamed", "boiled", "braised", "cold", "baked", "other"] as const;
export const ALLERGENS = ["nuts", "seafood", "milk", "egg"] as const;
export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
/** 反馈里可选的忌口 / 过敏 */
export const RESTRICTIONS = ["nuts", "seafood", "milk", "egg", "spicy", "cilantro"] as const;
export const RATING_KEYS = ["hygiene", "environment", "variety", "price", "speed", "freshness"] as const;

export type Group = (typeof GROUPS)[number];
export type Cooking = (typeof COOKING)[number];
export type Allergen = (typeof ALLERGENS)[number];
export type Restriction = (typeof RESTRICTIONS)[number];
export type RatingKey = (typeof RATING_KEYS)[number];
export type Bi = { zh: string; en: string };

export type MenuItem = {
  day: number; // 1 = 周一 … 7 = 周日
  meal: (typeof MEALS)[number];
  name: string;
  groups: Group[];
  cooking: Cooking;
  processed: boolean; // 深加工肉类
  sugary: boolean;
  spicy: boolean;
  cilantro: boolean;
  allergens: Allergen[];
};

export const GROUP_LABEL: Record<Group, Bi> = {
  staple: { zh: "主食", en: "Staples" },
  protein: { zh: "肉蛋鱼禽", en: "Protein" },
  vegetable: { zh: "蔬菜", en: "Vegetables" },
  dairy_soy: { zh: "奶豆类", en: "Dairy & soy" },
  fruit: { zh: "水果", en: "Fruit" },
  other: { zh: "其他", en: "Other" },
};
export const RESTRICTION_LABEL: Record<Restriction, Bi> = {
  nuts: { zh: "坚果", en: "Nuts" },
  seafood: { zh: "海鲜", en: "Seafood" },
  milk: { zh: "牛奶 / 乳糖不耐受", en: "Milk / lactose" },
  egg: { zh: "蛋类", en: "Egg" },
  spicy: { zh: "不吃辣", en: "No spicy food" },
  cilantro: { zh: "不吃香菜", en: "No cilantro" },
};
export const RATING_LABEL: Record<RatingKey, Bi> = {
  hygiene: { zh: "卫生", en: "Hygiene" },
  environment: { zh: "环境", en: "Environment" },
  variety: { zh: "食品品类", en: "Variety" },
  price: { zh: "价格", en: "Price" },
  speed: { zh: "出餐时间", en: "Serving time" },
  freshness: { zh: "食材新鲜度", en: "Freshness" },
};
const DAY: Bi[] = [
  { zh: "周一", en: "Mon" }, { zh: "周二", en: "Tue" }, { zh: "周三", en: "Wed" }, { zh: "周四", en: "Thu" },
  { zh: "周五", en: "Fri" }, { zh: "周六", en: "Sat" }, { zh: "周日", en: "Sun" },
];
export const dayLabel = (d: number): Bi => DAY[d - 1] ?? { zh: `第 ${d} 天`, en: `Day ${d}` };

/** 每份参考热量（千卡），按常见学生餐份量取整，仅用于估算热量分布 */
export const REF_KCAL: Record<Group, number> = { staple: 230, protein: 180, vegetable: 60, dairy_soy: 110, fruit: 60, other: 80 };
export const COOKING_KCAL: Record<Cooking, number> = { fried: 120, stir_fried: 40, braised: 30, baked: 20, steamed: 0, boiled: 0, cold: 10, other: 0 };

/** 建议值（可公开）：蔬菜份量占比、每周油炸与深加工肉类次数上限 */
export const TARGETS = { vegShare: 0.35, proteinShare: 0.25, stapleShare: 0.25, friedPerWeek: 1, processedPerWeek: 1, dayCoverage: 0.6 };

export type Level = "red" | "yellow";
export type Warning = { level: Level; kind: "fried" | "processed" | "vegetable" | "fruit" | "dairy_soy" | "sugary"; text: Bi };
export type ScoreRow = { key: string; label: Bi; actual: Bi; target: Bi; points: number; max: number };
export type DayAnalysis = { day: number; dishes: MenuItem[]; kcal: number; fried: number; processed: number; dinner: Bi[] };
export type MenuAnalysis = {
  days: DayAnalysis[];
  dishCount: number;
  share: Record<Group, number>; // 份量占比（不含“其他”）
  kcalShare: Record<Group, number>;
  kcalPerDay: number;
  radar: { key: string; label: Bi; value: number }[]; // 0–1，相对建议值
  scoreRows: ScoreRow[];
  score: number;
  warnings: Warning[];
  pagoda: Bi[];
  friedCount: number;
  friedStreak: number;
  processedCount: number;
  allergenDishes: { day: number; name: string; tags: Restriction[] }[];
};

export const dishKcal = (d: MenuItem) => {
  const gs = d.groups.length ? d.groups : (["other"] as Group[]);
  return Math.round(gs.reduce((a, g) => a + REF_KCAL[g], 0) / gs.length + COOKING_KCAL[d.cooking]);
};
const pct = (v: number) => `${Math.round(v * 100)}%`;
const zero = (): Record<Group, number> => ({ staple: 0, protein: 0, vegetable: 0, dairy_soy: 0, fruit: 0, other: 0 });
export const dishTags = (d: MenuItem): Restriction[] => [...d.allergens, ...(d.spicy ? (["spicy"] as const) : []), ...(d.cilantro ? (["cilantro"] as const) : [])];

function dinnerAdvice(dishes: MenuItem[]): Bi[] {
  const has = (g: Group) => dishes.some((d) => d.groups.includes(g));
  const count = (g: Group) => dishes.filter((d) => d.groups.includes(g)).length;
  const out: Bi[] = [];
  if (!has("vegetable")) out.push({ zh: "今天学校午餐没有蔬菜，建议晚餐安排两份蔬菜，其中一份是绿叶菜。", en: "No vegetables at school today: serve two vegetable dishes at dinner, one of them leafy greens." });
  else if (count("protein") >= 2 && count("vegetable") <= 1) out.push({ zh: "今天学校午餐肉类偏多，建议今晚家庭晚餐增加绿叶菜与豆制品。", en: "School lunch was meat-heavy today: add leafy greens and tofu at dinner." });
  if (dishes.some((d) => d.cooking === "fried")) out.push({ zh: "今天有油炸菜品，晚餐建议清淡少油，以蒸、煮为主。", en: "Fried food was served today: keep dinner light, steamed or boiled." });
  if (dishes.some((d) => d.processed)) out.push({ zh: "今天有深加工肉类，晚餐建议用新鲜的鱼、禽或瘦肉，不再安排火腿、香肠类。", en: "Processed meat was served today: use fresh fish, poultry or lean meat at dinner." });
  if (!has("dairy_soy")) out.push({ zh: "今天没有奶豆类，建议晚餐或睡前加一杯牛奶，或一份豆腐。", en: "No dairy or soy today: add a glass of milk or a tofu dish in the evening." });
  if (!has("fruit")) out.push({ zh: "今天没有水果，建议晚餐后加一份新鲜水果。", en: "No fruit today: add a serving of fresh fruit after dinner." });
  if (!has("staple")) out.push({ zh: "今天午餐主食不足，晚餐建议安排米饭或杂粮。", en: "Few staples at lunch: include rice or whole grains at dinner." });
  if (out.length === 0) out.push({ zh: "今天学校午餐搭配均衡，晚餐正常安排即可。", en: "School lunch was balanced today: a regular dinner is fine." });
  return out;
}

export function analyzeMenu(items: MenuItem[]): MenuAnalysis {
  const dayNums = [...new Set(items.map((i) => i.day))].sort((a, b) => a - b);
  const days: DayAnalysis[] = dayNums.map((day) => {
    const dishes = items.filter((i) => i.day === day);
    return { day, dishes, kcal: dishes.reduce((a, d) => a + dishKcal(d), 0), fried: dishes.filter((d) => d.cooking === "fried").length, processed: dishes.filter((d) => d.processed).length, dinner: dinnerAdvice(dishes) };
  });
  const n = days.length;
  const portions = zero();
  const kcal = zero();
  for (const d of items) {
    const gs = d.groups.length ? d.groups : (["other"] as Group[]);
    for (const g of gs) {
      portions[g] += 1 / gs.length;
      kcal[g] += dishKcal(d) / gs.length;
    }
  }
  const counted = GROUPS.filter((g) => g !== "other").reduce((a, g) => a + portions[g], 0);
  const kcalTotal = GROUPS.reduce((a, g) => a + kcal[g], 0);
  const share = zero();
  const kcalShare = zero();
  for (const g of GROUPS) {
    share[g] = g !== "other" && counted > 0 ? portions[g] / counted : 0;
    kcalShare[g] = kcalTotal > 0 ? kcal[g] / kcalTotal : 0;
  }
  const daysWith = (g: Group) => days.filter((d) => d.dishes.some((x) => x.groups.includes(g))).length;
  const friedCount = items.filter((i) => i.cooking === "fried").length;
  const processedCount = items.filter((i) => i.processed).length;
  const sugaryCount = items.filter((i) => i.sugary).length;
  // 连续油炸：相邻两天（day 相差 1）都有油炸
  let friedStreak = 0, run = 0, prev = -9;
  const streakDays: number[] = [];
  let best: number[] = [];
  for (const d of days) {
    if (d.fried > 0) {
      run = d.day === prev + 1 ? run + 1 : 1;
      if (run === 1) streakDays.length = 0;
      streakDays.push(d.day);
      prev = d.day;
      if (run > friedStreak) { friedStreak = run; best = [...streakDays]; }
    }
  }
  const need = Math.max(1, Math.ceil(n * TARGETS.dayCoverage));
  const cap = (v: number) => Math.max(0, Math.min(1, v));
  const vegDays = daysWith("vegetable"), proteinDays = daysWith("protein"), stapleDays = daysWith("staple"), dairyDays = daysWith("dairy_soy"), fruitDays = daysWith("fruit");
  const round = (v: number) => Math.round(v);
  const dayTxt = (k: number): Bi => ({ zh: `${k} / ${n} 天`, en: `${k} of ${n} days` });
  const times = (k: number): Bi => ({ zh: `${k} 次`, en: `${k}×` });
  const friedPts = Math.max(0, 15 - Math.max(0, friedCount - TARGETS.friedPerWeek) * 5 - (friedStreak >= 2 ? 5 : 0));
  const processedPts = processedCount === 0 ? 10 : processedCount === 1 ? 6 : processedCount === 2 ? 3 : 0;
  const scoreRows: ScoreRow[] = n === 0 ? [] : [
    { key: "vegetable", label: { zh: "蔬菜份量占比", en: "Vegetable share" }, actual: { zh: pct(share.vegetable), en: pct(share.vegetable) }, target: { zh: `≥ ${pct(TARGETS.vegShare)}`, en: `≥ ${pct(TARGETS.vegShare)}` }, points: round(20 * cap(share.vegetable / TARGETS.vegShare)), max: 20 },
    { key: "protein", label: { zh: "每天有肉蛋鱼禽", en: "Protein every day" }, actual: dayTxt(proteinDays), target: { zh: "每天", en: "Every day" }, points: round((20 * proteinDays) / n), max: 20 },
    { key: "staple", label: { zh: "每天有主食", en: "Staples every day" }, actual: dayTxt(stapleDays), target: { zh: "每天", en: "Every day" }, points: round((10 * stapleDays) / n), max: 10 },
    { key: "dairy_soy", label: { zh: "奶豆类", en: "Dairy & soy" }, actual: dayTxt(dairyDays), target: { zh: `≥ ${need} 天`, en: `≥ ${need} days` }, points: round(15 * cap(dairyDays / need)), max: 15 },
    { key: "fruit", label: { zh: "水果", en: "Fruit" }, actual: dayTxt(fruitDays), target: { zh: `≥ ${need} 天`, en: `≥ ${need} days` }, points: round(10 * cap(fruitDays / need)), max: 10 },
    { key: "fried", label: { zh: "少油炸", en: "Little fried food" }, actual: times(friedCount), target: { zh: `每周 ≤ ${TARGETS.friedPerWeek} 次，不连续`, en: `≤ ${TARGETS.friedPerWeek}× a week, not on consecutive days` }, points: friedPts, max: 15 },
    { key: "processed", label: { zh: "少深加工肉类", en: "Little processed meat" }, actual: times(processedCount), target: { zh: `每周 ≤ ${TARGETS.processedPerWeek} 次`, en: `≤ ${TARGETS.processedPerWeek}× a week` }, points: processedPts, max: 10 },
  ];

  const warnings: Warning[] = [];
  const names = (ds: number[], lang: "zh" | "en") => ds.map((d) => dayLabel(d)[lang]).join(lang === "zh" ? "、" : ", ");
  if (friedStreak >= 2) warnings.push({ level: "red", kind: "fried", text: { zh: `连续 ${friedStreak} 天出现油炸菜品（${names(best, "zh")}）。`, en: `Fried dishes on ${friedStreak} consecutive days (${names(best, "en")}).` } });
  if (friedCount > TARGETS.friedPerWeek) warnings.push({ level: friedCount >= 3 ? "red" : "yellow", kind: "fried", text: { zh: `高频油炸：本周油炸菜品 ${friedCount} 次，建议每周不超过 ${TARGETS.friedPerWeek} 次。`, en: `Frequent frying: ${friedCount} fried dishes this week; the suggested limit is ${TARGETS.friedPerWeek}.` } });
  if (processedCount > TARGETS.processedPerWeek) warnings.push({ level: processedCount >= 3 ? "red" : "yellow", kind: "processed", text: { zh: `深加工肉类 ${processedCount} 次，超过每周 ${TARGETS.processedPerWeek} 次的建议。`, en: `Processed meat ${processedCount} times, above the suggested ${TARGETS.processedPerWeek} per week.` } });
  if (n > 0 && vegDays < n) warnings.push({ level: "red", kind: "vegetable", text: { zh: `有 ${n - vegDays} 天没有蔬菜。`, en: `${n - vegDays} day(s) without vegetables.` } });
  else if (n > 0 && share.vegetable < 0.3) warnings.push({ level: "yellow", kind: "vegetable", text: { zh: `蔬菜份量占比 ${pct(share.vegetable)}，低于建议的 ${pct(TARGETS.vegShare)}。`, en: `Vegetable share is ${pct(share.vegetable)}, below the suggested ${pct(TARGETS.vegShare)}.` } });
  if (n > 0 && dairyDays < need) warnings.push({ level: "yellow", kind: "dairy_soy", text: { zh: `奶豆类只出现 ${dairyDays} 天，建议至少 ${need} 天。`, en: `Dairy or soy on only ${dairyDays} day(s); at least ${need} suggested.` } });
  if (n > 0 && fruitDays < need) warnings.push({ level: "yellow", kind: "fruit", text: { zh: `水果只出现 ${fruitDays} 天，建议至少 ${need} 天。`, en: `Fruit on only ${fruitDays} day(s); at least ${need} suggested.` } });
  if (sugaryCount >= 3) warnings.push({ level: "yellow", kind: "sugary", text: { zh: `含糖饮品或甜点 ${sugaryCount} 次，建议减少。`, en: `Sugary drinks or desserts ${sugaryCount} times; consider fewer.` } });

  const pagoda: Bi[] = [];
  if (n > 0) {
    if (share.vegetable < TARGETS.vegShare) pagoda.push({ zh: "蔬菜层：每餐至少两份蔬菜，其中一份深色绿叶菜。", en: "Vegetables: at least two vegetable dishes per meal, one dark leafy green." });
    if (share.protein > 0.4) pagoda.push({ zh: "肉蛋鱼禽层：份量已偏多，可把一份肉菜换成鱼虾或豆制品。", en: "Protein: already high; swap one meat dish for fish or soy." });
    if (proteinDays < n) pagoda.push({ zh: "肉蛋鱼禽层：每天都应有一份优质蛋白。", en: "Protein: include one quality protein dish every day." });
    if (dairyDays < need) pagoda.push({ zh: "奶豆层：每周至少三天安排牛奶、酸奶或豆制品。", en: "Dairy & soy: offer milk, yoghurt or tofu on most days." });
    if (fruitDays < need) pagoda.push({ zh: "水果层：每周至少三天配一份新鲜水果。", en: "Fruit: add fresh fruit on most days." });
    if (friedCount > TARGETS.friedPerWeek) pagoda.push({ zh: "油盐层：油炸改为蒸、煮、炖，每周最多一次且不连续。", en: "Oil & salt: replace frying with steaming or stewing; at most once a week." });
    if (processedCount > TARGETS.processedPerWeek) pagoda.push({ zh: "油盐层：火腿、培根、香肠等换成新鲜肉类。", en: "Oil & salt: replace ham, bacon and sausages with fresh meat." });
    if (stapleDays === n && share.staple < 0.15) pagoda.push({ zh: "谷薯层：主食可增加杂粮、薯类，做到粗细搭配。", en: "Grains: add whole grains or tubers alongside rice." });
    if (pagoda.length === 0) pagoda.push({ zh: "本周各层搭配基本符合膳食宝塔，保持即可。", en: "This week broadly matches the food pagoda; keep it up." });
  }

  return {
    days,
    dishCount: items.length,
    share,
    kcalShare,
    kcalPerDay: n > 0 ? Math.round(kcalTotal / n) : 0,
    radar: n === 0 ? [] : [
      { key: "vegetable", label: GROUP_LABEL.vegetable, value: cap(share.vegetable / TARGETS.vegShare) },
      { key: "protein", label: GROUP_LABEL.protein, value: cap(share.protein / TARGETS.proteinShare) },
      { key: "staple", label: GROUP_LABEL.staple, value: cap(share.staple / TARGETS.stapleShare) },
      { key: "dairy_soy", label: GROUP_LABEL.dairy_soy, value: cap(dairyDays / need) },
      { key: "fruit", label: GROUP_LABEL.fruit, value: cap(fruitDays / need) },
      { key: "light", label: { zh: "少油炸", en: "Less frying" }, value: friedPts / 15 },
    ],
    scoreRows,
    score: scoreRows.reduce((a, r) => a + r.points, 0),
    warnings,
    pagoda,
    friedCount,
    friedStreak,
    processedCount,
    allergenDishes: items.map((d) => ({ day: d.day, name: d.name, tags: dishTags(d) })).filter((d) => d.tags.length > 0),
  };
}

export type FeedbackRow = { liked: string[]; disliked: string[]; wish: string; restrictions: string[] } & Record<RatingKey, number>;
export type FeedbackSummary = {
  count: number;
  liked: { name: string; count: number }[];
  disliked: { name: string; count: number }[];
  wishes: { name: string; count: number }[];
  restrictions: { key: Restriction; count: number }[];
  ratings: { key: RatingKey; avg: number | null }[];
};

const tally = (values: string[], top: number) => {
  const m = new Map<string, number>();
  for (const v of values) { const k = v.trim(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, top);
};

/** 只输出汇总，不带任何账号信息 */
export function summarizeFeedback(rows: FeedbackRow[]): FeedbackSummary {
  return {
    count: rows.length,
    liked: tally(rows.flatMap((r) => r.liked), 3),
    disliked: tally(rows.flatMap((r) => r.disliked), 3),
    wishes: tally(rows.map((r) => r.wish), 8),
    restrictions: RESTRICTIONS.map((key) => ({ key, count: rows.filter((r) => r.restrictions.includes(key)).length })),
    ratings: RATING_KEYS.map((key) => ({ key, avg: rows.length ? Math.round((rows.reduce((a, r) => a + r[key], 0) / rows.length) * 10) / 10 : null })),
  };
}
