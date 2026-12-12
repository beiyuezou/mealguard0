import { useLanguage } from "./language-provider";

/** 路由错误 / 未找到时的双语提示 */
export function StatusMessage({ zh, en, detail }: { zh: string; en: string; detail?: string }) {
  const { t } = useLanguage();
  return <div className="p-10 text-center text-muted-foreground">{t(zh, en)}{detail}</div>;
}
