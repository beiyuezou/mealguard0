import { getRouteApi, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { AlertTriangle, Copy, Sparkles, ThumbsDown, ThumbsUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { analyzeMenuText, getStudentBoard, submitMenuFeedback } from "@/lib/menu.functions";
import { analyzeMenu, dayLabel, dishKcal, dishTags, GROUP_LABEL, GROUPS, RATING_KEYS, RATING_LABEL, RESTRICTION_LABEL, RESTRICTIONS, type FeedbackSummary, type MenuAnalysis, type MenuItem, type RatingKey, type Restriction } from "@/lib/nutrition";
import { useRoles } from "@/hooks/use-roles";
import { useLanguage } from "./language-provider";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

const route = getRouteApi("/board/student");

export const studentBoardQuery = (menuId?: string) =>
  queryOptions({ queryKey: ["student-board", menuId ?? null], queryFn: () => getStudentBoard({ data: menuId ? { menuId } : {} }) });

const card = "min-w-0 rounded-2xl bg-card p-5 shadow-card";
const pct = (v: number) => `${Math.round(v * 100)}%`;
const ERRORS = {
  credits: ["AI 额度不足，请在工作区充值后再试。", "AI credits have run out. Top up the workspace and try again."],
  busy: ["请求太频繁，请稍后再试。", "Too many requests. Please try again shortly."],
  empty: ["没有从文本里识别出菜品，请检查菜单内容。", "No dishes were found in the text. Please check the menu."],
  failed: ["AI 暂时没有响应，请稍后重试。", "The AI did not respond. Please try again later."],
} as const;

export function StudentMenuPage() {
  const { t, language } = useLanguage();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { data: board } = useSuspenseQuery(studentBoardQuery(search.menu));
  const [preview, setPreview] = useState<{ canteenName: string; weekStart: string; items: MenuItem[] } | null>(null);
  const shown = preview ?? board.menu;
  const analysis = useMemo(() => (shown ? analyzeMenu(shown.items) : null), [shown]);
  const tab = search.tab === "feedback" ? "feedback" : "menu";
  const setTab = (next: "menu" | "feedback") => void navigate({ to: ".", search: (prev) => ({ ...(prev.menu ? { menu: prev.menu } : {}), ...(next === "feedback" ? { tab: "feedback" as const } : {}) }), replace: true });
  const weekText = (d: string) => (language === "zh" ? `${d} 起一周` : `Week of ${d}`);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="text-sm font-medium text-primary">{t("学生食谱 · 下周吃什么、营养够不够", "Student menu · what's served and how balanced it is")}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("每周菜单体检与学生反馈", "Weekly menu check and student feedback")}</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">{t("AI 把菜单拆成菜品并打上类别标签，评分、占比和预警都按公开的固定规则计算。结果是给家长和食堂的参考线索，不是结论。", "AI splits the menu into dishes and tags them; scores, shares and alerts follow fixed, published rules. Results are guidance for families and canteens, not verdicts.")}</p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label={t("学生食谱视图", "Student menu views")} className="inline-flex rounded-full bg-muted p-1 text-sm">
          {(["menu", "feedback"] as const).map((k) => (
            <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`h-9 rounded-full px-4 font-medium focus-visible:outline-2 focus-visible:outline-ring ${tab === k ? "bg-card text-primary" : "text-muted-foreground hover:text-foreground"}`}>
              {k === "menu" ? t("菜单体检", "Menu check") : t("学生反馈", "Student feedback")}
            </button>
          ))}
        </div>
        {board.menus.length > 0 && (
          <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <span className="shrink-0">{t("菜单", "Menu")}</span>
            <select aria-label={t("选择菜单", "Choose a menu")} value={preview ? "" : (board.menu?.id ?? "")}
              onChange={(e) => { setPreview(null); void navigate({ to: ".", search: (prev) => ({ ...(prev.tab ? { tab: prev.tab } : {}), menu: e.target.value }) }); }}
              className="h-9 min-w-0 max-w-[16rem] rounded-md border border-input bg-card px-2 text-foreground">
              {preview && <option value="">{t("刚上传（未发布）", "Just uploaded (not published)")}</option>}
              {board.menus.map((m) => <option key={m.id} value={m.id}>{m.canteenName} · {weekText(m.weekStart)}{m.isSample ? t("（示例）", " (sample)") : ""}</option>)}
            </select>
          </label>
        )}
      </div>

      {tab === "menu" ? (
        <div className="mt-6 space-y-6">
          <UploadCard onPreview={setPreview} onPublished={(id) => { setPreview(null); void navigate({ to: ".", search: { menu: id } }); }} />
          {shown && analysis ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-lg font-semibold">{shown.canteenName} · {weekText(shown.weekStart)}</h2>
                {preview && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">{t("仅你可见，未发布", "Visible to you only, not published")}</span>}
                {!preview && board.menu?.isSample && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">{t("示例菜单，非真实数据", "Sample menu, not real data")}</span>}
              </div>
              <AnalysisView a={analysis} />
              <p className="text-xs leading-relaxed text-muted-foreground">{t("菜品类别、做法和过敏原标签由 AI 生成，仅供参考；过敏学生请以食堂公布的配料为准。热量按每类食物的参考份量估算，不是实测值。", "Dish categories, cooking methods and allergen tags are AI-generated and for reference only; students with allergies should rely on the canteen's published ingredients. Calories are estimated from reference portions, not measured.")}</p>
            </>
          ) : (
            <p className={`${card} text-muted-foreground`}>{t("还没有菜单。上传一份每周菜单即可看到分析。", "No menu yet. Upload a weekly menu to see its analysis.")}</p>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {board.menu ? (
            <>
              <h2 className="text-lg font-semibold">{board.menu.canteenName} · {weekText(board.menu.weekStart)}</h2>
              <FeedbackSummaryView s={board.feedback} />
              <FeedbackForm menuId={board.menu.id} items={board.menu.items} />
            </>
          ) : (
            <p className={`${card} text-muted-foreground`}>{t("发布菜单后才能收集反馈。", "Feedback opens once a menu is published.")}</p>
          )}
        </div>
      )}
    </main>
  );
}

function UploadCard({ onPreview, onPublished }: { onPreview: (p: { canteenName: string; weekStart: string; items: MenuItem[] }) => void; onPublished: (id: string) => void }) {
  const { t } = useLanguage();
  const { signedIn, roles } = useRoles();
  const qc = useQueryClient();
  const [canteenName, setCanteenName] = useState("");
  const [weekStart, setWeekStart] = useState("");
  const [text, setText] = useState("");
  const [publish, setPublish] = useState(false);
  const run = useServerFn(analyzeMenuText);
  const m = useMutation({
    mutationFn: () => run({ data: { text, canteenName, weekStart, publish: publish && !!roles?.reviewer } }),
    onSuccess: async (r) => {
      if (!r.ok) { const [zh, en] = ERRORS[r.error]; toast.error(t(zh, en)); return; }
      if (r.id) {
        await qc.invalidateQueries({ queryKey: ["student-board"] });
        toast.success(t("菜单已发布，所有人可见。", "Menu published for everyone."));
        onPublished(r.id);
      } else {
        onPreview({ canteenName: canteenName.trim(), weekStart, items: r.items });
        toast.success(t(`已识别 ${r.items.length} 个菜品。`, `${r.items.length} dishes recognised.`));
      }
    },
    onError: (e) => toast.error(e instanceof Error && e.message.includes("审阅员") ? t("发布需要审阅员权限。", "Publishing needs a reviewer account.") : t("分析失败，请稍后重试。", "Analysis failed. Please try again.")),
  });
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 200_000) { toast.error(t("文件太大，请只保留一周的菜单。", "File too large. Keep one week of menu only.")); return; }
    const buf = await file.arrayBuffer();
    let s = new TextDecoder("utf-8").decode(buf);
    if (s.includes("\uFFFD")) s = new TextDecoder("gbk").decode(buf);
    setText(s.replace(/^\uFEFF/, "").slice(0, 6000));
  };
  const ready = canteenName.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(weekStart) && text.trim().length >= 10;

  return (
    <section className={card} aria-labelledby="upload-title">
      <h2 id="upload-title" className="flex items-center gap-2 font-semibold"><Upload className="size-4 text-primary" />{t("上传每周菜单", "Upload a weekly menu")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("粘贴菜单文字，或选择 CSV / TXT 文件。写明星期几和菜名即可，例如“周一：米饭、红烧鸡腿、清炒小白菜”。", "Paste the menu or choose a CSV / TXT file. Weekdays and dish names are enough, e.g. “Mon: rice, braised chicken, stir-fried greens”.")}</p>
      {signedIn ? (
        <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (ready && !m.isPending) m.mutate(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block text-muted-foreground">{t("学校 / 食堂名称", "School / canteen")}</span>
              <Input value={canteenName} maxLength={60} onChange={(e) => setCanteenName(e.target.value)} /></label>
            <label className="text-sm"><span className="mb-1 block text-muted-foreground">{t("这一周的周一日期", "Monday of that week")}</span>
              <Input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} /></label>
          </div>
          <label className="block text-sm"><span className="mb-1 block text-muted-foreground">{t("菜单内容", "Menu text")}</span>
            <Textarea rows={6} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-9 cursor-pointer items-center rounded-md border border-input px-3 text-sm hover:bg-muted focus-within:outline-2 focus-within:outline-ring">
              {t("选择文件", "Choose file")}
              <input type="file" accept=".csv,.txt,text/plain,text/csv" className="sr-only" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {roles?.reviewer && (
              <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={publish} onChange={(e) => setPublish(e.target.checked)} />{t("发布给所有人", "Publish for everyone")}</label>
            )}
            <Button type="submit" disabled={!ready || m.isPending} className="ml-auto"><Sparkles className="size-4" />{m.isPending ? t("AI 分析中，约半分钟…", "Analysing, about 30 s…") : t("AI 分析菜单", "Analyse with AI")}</Button>
          </div>
          {!roles?.reviewer && <p className="text-xs text-muted-foreground">{t("分析结果只有你自己能看到；发布给所有人需要审阅员账号。", "Only you can see the result; publishing for everyone needs a reviewer account.")}</p>}
        </form>
      ) : (
        <p className="mt-4 text-sm"><Link to="/auth" className="font-medium text-primary underline underline-offset-4">{t("登录", "Sign in")}</Link>{t(" 后可以上传菜单并让 AI 分析。", " to upload a menu and analyse it with AI.")}</p>
      )}
    </section>
  );
}

function Radar({ axes }: { axes: MenuAnalysis["radar"] }) {
  const { t } = useLanguage();
  const c = 130, r = 82, n = axes.length;
  const pt = (i: number, v: number) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v] as const; };
  const poly = (v: (i: number) => number) => axes.map((_, i) => pt(i, v(i)).map((x) => x.toFixed(1)).join(",")).join(" ");
  return (
    <svg viewBox="0 0 260 260" className="mx-auto w-full max-w-[280px]" role="img" aria-label={t("营养雷达图：", "Nutrition radar: ") + axes.map((a) => `${t(a.label.zh, a.label.en)} ${pct(a.value)}`).join(", ")}>
      {[0.25, 0.5, 0.75, 1].map((v) => <polygon key={v} points={poly(() => v)} fill="none" className="stroke-border" strokeWidth="1" />)}
      {axes.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={c} y1={c} x2={x} y2={y} className="stroke-border" strokeWidth="1" />; })}
      <polygon points={poly((i) => Math.max(0.04, axes[i]?.value ?? 0))} className="fill-primary/20 stroke-primary" strokeWidth="2" />
      {axes.map((a, i) => { const [x, y] = pt(i, 1.26); return <text key={a.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-[11px]">{t(a.label.zh, a.label.en)}</text>; })}
    </svg>
  );
}

function Bars({ title, values }: { title: string; values: MenuAnalysis["share"] }) {
  const { t } = useLanguage();
  return (
    <div>
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="mt-2 space-y-1.5 text-sm">
        {GROUPS.filter((g) => values[g] > 0 || g !== "other").map((g) => (
          <li key={g} className="grid grid-cols-[5.5rem_minmax(0,1fr)_3rem] items-center gap-2">
            <span className="truncate text-muted-foreground">{t(GROUP_LABEL[g].zh, GROUP_LABEL[g].en)}</span>
            <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: pct(values[g]) }} /></span>
            <span className="text-right">{pct(values[g])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnalysisView({ a }: { a: MenuAnalysis }) {
  const { t, language } = useLanguage();
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(t("已复制，可以粘贴到家校群。", "Copied — paste it into the parents' group.")); }
    catch { toast.error(t("复制失败，请手动选择文字。", "Copy failed. Please select the text manually.")); }
  };
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={card} aria-labelledby="score-title">
          <div className="flex items-end justify-between gap-4">
            <h3 id="score-title" className="font-semibold">{t("营养评分表", "Nutrition score table")}</h3>
            <p className="text-sm text-muted-foreground"><span className="text-3xl font-semibold text-foreground">{a.score}</span> / 100</p>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">{t("项目", "Item")}</th><th className="py-2 pr-3 font-medium">{t("本周", "This week")}</th><th className="py-2 pr-3 font-medium">{t("建议", "Suggested")}</th><th className="py-2 text-right font-medium">{t("得分", "Points")}</th>
              </tr></thead>
              <tbody>{a.scoreRows.map((r) => (
                <tr key={r.key} className="border-b border-border/60 last:border-0">
                  <td className="py-2 pr-3">{t(r.label.zh, r.label.en)}</td><td className="py-2 pr-3">{t(r.actual.zh, r.actual.en)}</td><td className="py-2 pr-3 text-muted-foreground">{t(r.target.zh, r.target.en)}</td><td className="py-2 text-right">{r.points} / {r.max}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </section>
        <section className={card} aria-labelledby="warn-title">
          <h3 id="warn-title" className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-primary" />{t("需要关注", "Needs attention")}</h3>
          {a.warnings.length === 0 ? <p className="mt-3 rounded-xl bg-status-green-soft p-3 text-sm">{t("本周没有油炸、深加工肉类或搭配方面的预警。", "No frying, processed-meat or balance alerts this week.")}</p> : (
            <ul className="mt-3 space-y-2 text-sm">{a.warnings.map((w, i) => (
              <li key={i} className={`flex gap-2 rounded-xl p-3 ${w.level === "red" ? "bg-status-red-soft" : "bg-status-yellow-soft"}`}>
                <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${w.level === "red" ? "bg-status-red" : "bg-status-yellow"}`} aria-hidden />
                <span><span className="sr-only">{w.level === "red" ? t("重点：", "High: ") : t("提示：", "Note: ")}</span>{t(w.text.zh, w.text.en)}</span>
              </li>))}</ul>
          )}
        </section>
      </div>

      <section className={card} aria-labelledby="radar-title">
        <h3 id="radar-title" className="font-semibold">{t("AI 营养雷达", "AI nutrition radar")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t(`共 ${a.dishCount} 个菜品，按参考份量估算每天约 ${a.kcalPerDay} 千卡。雷达越靠外越接近建议值。`, `${a.dishCount} dishes; about ${a.kcalPerDay} kcal a day by reference portions. Further out means closer to the suggested level.`)}</p>
        <div className="mt-4 grid items-center gap-6 md:grid-cols-3">
          <Radar axes={a.radar} />
          <Bars title={t("份量占比（主食 / 蛋白质 / 蔬菜…）", "Portion share")} values={a.share} />
          <Bars title={t("热量分布（估算）", "Calorie distribution (estimated)")} values={a.kcalShare} />
        </div>
      </section>

      <section className={card} aria-labelledby="pagoda-title">
        <h3 id="pagoda-title" className="font-semibold">{t("膳食宝塔搭配建议", "Food pagoda suggestions")}</h3>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">{a.pagoda.map((p, i) => <li key={i}>{t(p.zh, p.en)}</li>)}</ul>
      </section>

      <section aria-labelledby="days-title">
        <h3 id="days-title" className="font-semibold">{t("每日菜品与家庭晚餐互补建议", "Daily dishes and dinner balance")}</h3>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {a.days.map((d) => {
            const tips = d.dinner.map((x) => x[language]).join(language === "zh" ? "" : " ");
            return (
              <article key={d.day} className={card}>
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="font-semibold">{t(dayLabel(d.day).zh, dayLabel(d.day).en)}</h4>
                  <span className="text-xs text-muted-foreground">{t(`约 ${d.kcal} 千卡`, `≈ ${d.kcal} kcal`)}</span>
                </div>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {d.dishes.map((x, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{x.name}</span>
                      <span className="text-xs text-muted-foreground">{t(`${dishKcal(x)} 千卡`, `${dishKcal(x)} kcal`)}</span>
                      {x.cooking === "fried" && <span className="rounded-full bg-status-red-soft px-2 py-0.5 text-xs">{t("油炸", "Fried")}</span>}
                      {x.processed && <span className="rounded-full bg-status-yellow-soft px-2 py-0.5 text-xs">{t("深加工肉", "Processed meat")}</span>}
                      {dishTags(x).map((tag) => <span key={tag} className="rounded-full border border-status-red px-2 py-0.5 text-xs font-medium text-status-red">{t(RESTRICTION_TAG[tag].zh, RESTRICTION_TAG[tag].en)}</span>)}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 rounded-xl bg-accent/60 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-primary">{t("今晚怎么补", "Dinner balance")}</span>
                    <button type="button" onClick={() => void copy(`${t(dayLabel(d.day).zh, dayLabel(d.day).en)}${language === "zh" ? "：" : ": "}${tips}`)} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-primary hover:bg-card focus-visible:outline-2 focus-visible:outline-ring"><Copy className="size-3.5" />{t("复制", "Copy")}</button>
                  </div>
                  <ul className="mt-1 space-y-1">{d.dinner.map((x, i) => <li key={i}>{t(x.zh, x.en)}</li>)}</ul>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}

/** 菜品上的短标签 */
const RESTRICTION_TAG: Record<Restriction, { zh: string; en: string }> = {
  nuts: { zh: "含坚果", en: "Nuts" }, seafood: { zh: "含海鲜", en: "Seafood" }, milk: { zh: "含牛奶", en: "Milk" },
  egg: { zh: "含蛋", en: "Egg" }, spicy: { zh: "辣", en: "Spicy" }, cilantro: { zh: "含香菜", en: "Cilantro" },
};

function Rank({ title, icon, rows, empty }: { title: string; icon: React.ReactNode; rows: { name: string; count: number }[]; empty: string }) {
  const { t } = useLanguage();
  return (
    <section className={card}>
      <h3 className="flex items-center gap-2 font-semibold">{icon}{title}</h3>
      {rows.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{empty}</p> : (
        <ol className="mt-3 space-y-2 text-sm">{rows.map((r, i) => (
          <li key={r.name} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2">
            <span className="text-muted-foreground">{i + 1}</span><span className="truncate">{r.name}</span><span className="text-muted-foreground">{t(`${r.count} 票`, `${r.count} votes`)}</span>
          </li>))}</ol>
      )}
    </section>
  );
}

function FeedbackSummaryView({ s }: { s: FeedbackSummary }) {
  const { t } = useLanguage();
  const none = t("还没有人反馈。", "No feedback yet.");
  return (
    <>
      <p className="text-sm text-muted-foreground">{t(`已收到 ${s.count} 份反馈。这里只显示汇总，不显示任何人的账号或姓名。`, `${s.count} responses so far. Only totals are shown — never accounts or names.`)}</p>
      <div className="grid gap-6 md:grid-cols-2">
        <Rank title={t("最受欢迎的菜", "Most liked dishes")} icon={<ThumbsUp className="size-4 text-primary" />} rows={s.liked} empty={none} />
        <Rank title={t("不受欢迎的菜", "Least liked dishes")} icon={<ThumbsDown className="size-4 text-primary" />} rows={s.disliked} empty={none} />
      </div>
      <section className={card}>
        <h3 className="font-semibold">{t("忌口与过敏", "Dietary restrictions and allergies")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t("有学生提出的项目会高亮，食堂配餐时请留意。", "Items raised by students are highlighted for the canteen's attention.")}</p>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">{s.restrictions.map((r) => (
          <li key={r.key} className={`rounded-full px-3 py-1.5 ${r.count > 0 ? "border border-status-red font-medium text-status-red" : "bg-muted text-muted-foreground"}`}>
            {t(RESTRICTION_LABEL[r.key].zh, RESTRICTION_LABEL[r.key].en)} · {r.count}
          </li>))}</ul>
      </section>
      <div className="grid gap-6 md:grid-cols-2">
        <section className={card}>
          <h3 className="font-semibold">{t("食堂六项评分", "Canteen ratings")}</h3>
          <ul className="mt-3 space-y-2 text-sm">{s.ratings.map((r) => (
            <li key={r.key} className="grid grid-cols-[6rem_minmax(0,1fr)_3.5rem] items-center gap-2">
              <span className="truncate text-muted-foreground">{t(RATING_LABEL[r.key].zh, RATING_LABEL[r.key].en)}</span>
              <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${((r.avg ?? 0) / 5) * 100}%` }} /></span>
              <span className="text-right">{r.avg === null ? "—" : `${r.avg.toFixed(1)} / 5`}</span>
            </li>))}</ul>
        </section>
        <section className={card}>
          <h3 className="font-semibold">{t("想吃的菜", "Dishes students want")}</h3>
          {s.wishes.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{none}</p> : (
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">{s.wishes.map((w) => <li key={w.name} className="rounded-full bg-accent px-3 py-1.5">{w.name} · {w.count}</li>)}</ul>
          )}
        </section>
      </div>
    </>
  );
}

function FeedbackForm({ menuId, items }: { menuId: string; items: MenuItem[] }) {
  const { t } = useLanguage();
  const { signedIn } = useRoles();
  const qc = useQueryClient();
  const dishes = useMemo(() => [...new Set(items.map((i) => i.name))], [items]);
  const [votes, setVotes] = useState<Record<string, "up" | "down">>({});
  const [restrictions, setRestrictions] = useState<Restriction[]>([]);
  const [ratings, setRatings] = useState<Partial<Record<RatingKey, number>>>({});
  const [wish, setWish] = useState("");
  const send = useServerFn(submitMenuFeedback);
  const complete = RATING_KEYS.every((k) => ratings[k] !== undefined);
  const m = useMutation({
    mutationFn: () => send({ data: {
      menuId, wish, restrictions,
      liked: dishes.filter((d) => votes[d] === "up"), disliked: dishes.filter((d) => votes[d] === "down"),
      ratings: { hygiene: ratings.hygiene ?? 3, environment: ratings.environment ?? 3, variety: ratings.variety ?? 3, price: ratings.price ?? 3, speed: ratings.speed ?? 3, freshness: ratings.freshness ?? 3 },
    } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["student-board"] }); toast.success(t("反馈已提交，谢谢！", "Feedback submitted. Thank you!")); },
    onError: () => toast.error(t("提交失败，请稍后重试。", "Could not submit. Please try again.")),
  });
  const vote = (d: string, v: "up" | "down") => setVotes((p) => { const next = { ...p }; if (p[d] === v) delete next[d]; else next[d] = v; return next; });

  return (
    <section className={card} aria-labelledby="fb-title">
      <h3 id="fb-title" className="font-semibold">{t("我来反馈", "Give feedback")}</h3>
      {!signedIn ? (
        <p className="mt-3 text-sm"><Link to="/auth" className="font-medium text-primary underline underline-offset-4">{t("登录", "Sign in")}</Link>{t(" 后可以提交反馈。", " to give feedback.")}</p>
      ) : (
        <form className="mt-4 space-y-6" onSubmit={(e) => { e.preventDefault(); if (complete && !m.isPending) m.mutate(); }}>
          <fieldset>
            <legend className="text-sm font-medium">{t("这些菜喜欢吗？", "Do you like these dishes?")}</legend>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">{dishes.map((d) => (
              <li key={d} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-muted/50 py-1 pl-3 pr-1 text-sm">
                <span className="truncate">{d}</span>
                <span className="flex gap-1">
                  <button type="button" aria-pressed={votes[d] === "up"} aria-label={t(`喜欢 ${d}`, `Like ${d}`)} onClick={() => vote(d, "up")} className={`flex size-9 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring ${votes[d] === "up" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card"}`}><ThumbsUp className="size-4" /></button>
                  <button type="button" aria-pressed={votes[d] === "down"} aria-label={t(`不喜欢 ${d}`, `Dislike ${d}`)} onClick={() => vote(d, "down")} className={`flex size-9 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring ${votes[d] === "down" ? "bg-foreground text-background" : "text-muted-foreground hover:bg-card"}`}><ThumbsDown className="size-4" /></button>
                </span>
              </li>))}</ul>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium">{t("忌口或过敏（可多选）", "Restrictions or allergies (choose any)")}</legend>
            <div className="mt-2 flex flex-wrap gap-2">{RESTRICTIONS.map((r) => {
              const on = restrictions.includes(r);
              return <button key={r} type="button" aria-pressed={on} onClick={() => setRestrictions((p) => (on ? p.filter((x) => x !== r) : [...p, r]))} className={`h-9 rounded-full px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring ${on ? "border border-status-red font-medium text-status-red" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{t(RESTRICTION_LABEL[r].zh, RESTRICTION_LABEL[r].en)}</button>;
            })}</div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium">{t("给食堂打分（1 最差，5 最好）", "Rate the canteen (1 worst, 5 best)")}</legend>
            <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">{RATING_KEYS.map((k) => (
              <div key={k} role="radiogroup" aria-label={t(RATING_LABEL[k].zh, RATING_LABEL[k].en)} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                <span className="truncate text-muted-foreground">{t(RATING_LABEL[k].zh, RATING_LABEL[k].en)}</span>
                <span className="flex gap-1">{[1, 2, 3, 4, 5].map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={ratings[k] === v} onClick={() => setRatings((p) => ({ ...p, [k]: v }))} className={`size-9 rounded-full focus-visible:outline-2 focus-visible:outline-ring ${ratings[k] === v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{v}</button>))}</span>
              </div>))}</div>
          </fieldset>
          <label className="block text-sm"><span className="mb-1 block font-medium">{t("最想吃的一道菜（选填）", "One dish you would like (optional)")}</span>
            <Input value={wish} maxLength={20} onChange={(e) => setWish(e.target.value)} className="max-w-xs" /></label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!complete || m.isPending}>{m.isPending ? t("提交中…", "Submitting…") : t("提交反馈", "Submit feedback")}</Button>
            <p className="text-xs text-muted-foreground">{complete ? t("请不要填写姓名、班级等个人信息；再次提交会替换你上次的反馈。", "Please leave out names or classes; submitting again replaces your earlier feedback.") : t("请先完成六项打分。", "Please complete all six ratings first.")}</p>
          </div>
        </form>
      )}
    </section>
  );
}
