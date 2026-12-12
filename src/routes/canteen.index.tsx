import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Search } from "lucide-react";
import { searchCanteens } from "@/lib/data.functions";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/canteen/")({
  head: () => ({
    meta: [
      { title: "食堂档案 · MealSafe" },
      { name: "description", content: "按食品经营许可证编号或食堂名称查找食堂月度体检档案。" },
      { property: "og:title", content: "食堂档案 · MealSafe" },
      { property: "og:description", content: "查找食堂月度体检档案" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CanteenSearch,
});

function CanteenSearch() {
  const { t } = useLanguage();
  const [q, setQ] = useState("");
  const search = useServerFn(searchCanteens);
  const { data, isFetching } = useQuery({ queryKey: ["search", q], queryFn: () => search({ data: { q } }), enabled: q.trim().length > 0 });
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t("查找食堂档案", "Find a canteen record")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("输入食品经营许可证编号（JY 开头）或食堂名称。", "Enter a food business licence number (starting with JY) or a canteen name.")}</p>
      <div className="relative mt-6">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("例如：JY1330… 或 西湖实验小学", "e.g. JY1330… or a school name")} className="h-11 pl-9" aria-label={t("许可证编号或食堂名称", "Licence number or canteen name")} />
      </div>
      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl bg-card shadow-card">
        {(data ?? []).map((c) => (
          <li key={c.license}>
            <Link to="/canteen/$license" params={{ license: c.license }}  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-muted/50">
              <div className="min-w-0"><div className="truncate font-medium">{c.name}</div><div className="num text-xs text-muted-foreground">{c.license}</div></div>
              <span className="text-xs text-muted-foreground">{c.region}</span>
            </Link>
          </li>
        ))}
        {q && !isFetching && data?.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{t("没有找到匹配的食堂", "No matching canteen")}</li>}
        {!q && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{t("也可以在总览的风险排行里点击食堂进入档案", "You can also open a record from the overview risk ranking")}</li>}
      </ul>
    </main>
  );
}
