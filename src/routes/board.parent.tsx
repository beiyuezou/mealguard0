import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Search, ShieldCheck, EyeOff, FileSearch } from "lucide-react";
import { searchCanteens } from "@/lib/data.functions";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/board/parent")({
  head: () => ({
    meta: [
      { title: "家长看板 · MealSafe" },
      { name: "description", content: "家长看得懂的食堂月度记录：吃了什么、留样多久、碗筷哪天消毒，每条都能看算式和来源。" },
      { property: "og:title", content: "家长看板 · MealSafe" },
      { property: "og:description", content: "看得懂、用得上的校园食堂记录" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ParentBoard,
});

function ParentBoard() {
  const { t } = useLanguage();
  const [q, setQ] = useState("");
  const search = useServerFn(searchCanteens);
  const { data: hits = [], isFetching } = useQuery({ queryKey: ["canteen-search", q], queryFn: () => search({ data: { q } }), enabled: q.trim().length > 0 });
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <p className="text-sm font-medium text-primary">{t("家长看板 · 看得懂、用得上", "Parents · clear and practical")}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("孩子学校的食堂，这个月怎么样？", "How was your child's school canteen this month?")}</h1>
      <p className="mt-2 text-muted-foreground">{t("这个月吃了什么、剩菜留了多久、碗筷哪天消毒，都用大白话讲清楚。", "What was served, how long food samples were kept, when dishes were disinfected — in plain words.")}</p>
      <label className="relative mt-6 block">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label={t("搜索学校食堂", "Search school canteen")} className="h-12 pl-9 text-base" placeholder={t("输入学校或食堂名称", "Enter a school or canteen name")} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {q.trim() && (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl bg-card shadow-card">
          {hits.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">{isFetching ? t("查找中…", "Searching…") : t("没有找到，换个关键词试试", "Nothing found, try another keyword")}</li>}
          {hits.map((h) => (
            <li key={h.license}>
              <Link to="/canteen/$license" params={{ license: h.license }} search={{ parent: true }} className="block px-4 py-3 hover:bg-muted/50">
                <div className="font-medium">{h.name}</div>
                <div className="text-xs text-muted-foreground">{h.region}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-8 space-y-3 text-sm">
        <li className="flex gap-3 rounded-xl bg-muted/50 p-4"><FileSearch className="size-5 shrink-0 text-primary" /><span><b>{t("能点开看原始记录", "Open the records")}</b>{t("，每条都给出算式和依据。", " — every item shows its formula and evidence.")}</span></li>
        <li className="flex gap-3 rounded-xl bg-muted/50 p-4"><EyeOff className="size-5 shrink-0 text-primary" /><span><b>{t("不展示个人信息", "No personal information")}</b>{t("，晨检和健康证只给汇总。", " — health checks are summaries only.")}</span></li>
        <li className="flex gap-3 rounded-xl bg-muted/50 p-4"><ShieldCheck className="size-5 shrink-0 text-primary" /><span><b>{t("只给线索不给结论", "Leads, not verdicts")}</b>{t("，异常只作提示，判定交给人工。", " — anomalies are hints; people decide.")}</span></li>
      </ul>
    </main>
  );
}
