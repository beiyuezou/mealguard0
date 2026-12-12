import { createFileRoute } from "@tanstack/react-router";
import { AskBox } from "@/components/ask-box";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/chat/")({
  component: ChatHome,
});

function ChatHome() {
  const { t } = useLanguage();
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <h1 className="mb-2 text-xl font-semibold">{t("有什么想问 MealSafe 的？", "What would you like to ask MealSafe?")}</h1>
        <p className="mb-4 text-sm text-muted-foreground">{t("回答结构：一句话答案 → 依据 → 出处标签 → 推荐追问。", "Answer format: one-line answer → evidence → source tag → follow-up questions.")}</p>
        <AskBox suggestions={[t("金华留样时长不达标最多的 10 家食堂", "Which 10 Jinhua canteens have the most sample retention issues?"), t("本月风险分最高的 5 家食堂", "Which 5 canteens have the highest risk scores this month?"), t("能看到晨检记录吗？", "Can I see morning health check records?")]} />
      </div>
    </div>
  );
}
