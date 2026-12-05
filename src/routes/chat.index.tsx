import { createFileRoute } from "@tanstack/react-router";
import { AskBox } from "@/components/ask-box";

export const Route = createFileRoute("/chat/")({
  component: () => (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <h1 className="mb-2 text-xl font-semibold">有什么想问体检官的？</h1>
        <p className="mb-4 text-sm text-muted-foreground">回答结构：一句话答案 → 依据 → 出处标签 → 推荐追问。</p>
        <AskBox suggestions={["金华留样时长不达标最多的 10 家食堂", "本月风险分最高的 5 家食堂", "能看到晨检记录吗？"]} />
      </div>
    </div>
  ),
});
