import { Link } from "@tanstack/react-router";
import { useLanguage } from "./language-provider";

export function SiteFooter() {
  const { t } = useLanguage();
  return (
    <footer className="mt-12 border-t border-border bg-muted/30">
      <div className="mx-auto max-w-7xl space-y-1 px-4 py-6 text-xs text-muted-foreground">
        <p>
          {t("数据来源：", "Data source: ")}
          <a href="https://data.zjzwfw.gov.cn" target="_blank" rel="noreferrer" className="underline">{t("浙江省公共数据开放平台", "Zhejiang Public Data Open Platform")}</a>
          {t("，按平台开放协议使用；数据为历史记录，不是实时监控。示例数据另有标注，不是平台数据。", ", used under the platform's open-data terms. Data is historical, not live monitoring. Sample data is labelled separately and is not platform data.")}
        </p>
        <p>{t("风险是线索不是处罚结论，所有异常均需人工复核。AI 回答由人工智能生成，仅供参考。", "Risks are leads, not penalties; every anomaly needs human review. AI answers are machine-generated and for reference only.")}</p>
        <p className="no-print">
          <Link to="/legal" className="underline">{t("法律声明与隐私说明", "Legal & privacy")}</Link>
          {" · "}
          <Link to="/legal" hash="correction" className="underline">{t("数据纠错", "Report a data error")}</Link>
        </p>
      </div>
    </footer>
  );
}
