import { createFileRoute } from "@tanstack/react-router";
import { StatusMessage } from "@/components/status-message";
import { StudentMenuPage, studentBoardQuery } from "@/components/student-menu";

export const Route = createFileRoute("/board/student")({
  validateSearch: (s: Record<string, unknown>): { menu?: string; tab?: "feedback" } => ({
    ...(typeof s["menu"] === "string" && /^[0-9a-f-]{36}$/i.test(s["menu"]) ? { menu: s["menu"] } : {}),
    ...(s["tab"] === "feedback" ? { tab: "feedback" as const } : {}),
  }),
  loaderDeps: ({ search }) => ({ menu: search.menu }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(studentBoardQuery(deps.menu)),
  head: () => ({
    meta: [
      { title: "学生食谱 · MealSafe" },
      { name: "description", content: "上传每周菜单，查看营养评分、油炸预警、膳食宝塔搭配和家庭晚餐互补建议，并收集学生对食堂的反馈。" },
      { property: "og:title", content: "学生食谱 · MealSafe" },
      { property: "og:description", content: "下周吃什么、营养够不够、晚餐怎么补" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: () => <StatusMessage zh="学生食谱暂时打不开，请稍后刷新重试。" en="The student menu could not be loaded. Please refresh and try again." />,
  notFoundComponent: () => <StatusMessage zh="没有找到这份菜单。" en="Menu not found." />,
  component: StudentMenuPage,
});
