import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-muted/30">
      <div className="mx-auto max-w-7xl space-y-1 px-4 py-6 text-xs text-muted-foreground">
        <p>
          数据来源：
          <a href="https://data.zjzwfw.gov.cn" target="_blank" rel="noreferrer" className="underline">浙江省公共数据开放平台</a>
          ，按平台开放协议使用；数据为历史记录，不是实时监控。示例数据另有标注，不是平台数据。
        </p>
        <p>风险是线索不是处罚结论，所有异常均需人工复核。AI 回答由人工智能生成，仅供参考。</p>
        <p className="no-print">
          <Link to="/legal" className="underline">法律声明与隐私说明</Link>
          {" · "}
          <Link to="/legal" hash="correction" className="underline">数据纠错</Link>
        </p>
      </div>
    </footer>
  );
}
