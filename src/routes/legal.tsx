import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { submitCorrection } from "@/lib/review.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      { title: "法律声明与隐私说明 · 食堂体检官" },
      { name: "description", content: "数据来源、使用目的、个人信息保护、AI 生成内容标识与数据纠错渠道。" },
      { property: "og:title", content: "法律声明与隐私说明 · 食堂体检官" },
      { property: "og:description", content: "数据来源、隐私保护与纠错渠道" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LegalPage,
});

function LegalPage() {
  const send = useServerFn(submitCorrection);
  const [license, setLicense] = useState("");
  const [content, setContent] = useState("");
  const [contact, setContact] = useState("");
  const m = useMutation({
    mutationFn: () => send({ data: { content, ...(license.trim() ? { license: license.trim().toUpperCase() } : {}), ...(contact.trim() ? { contact: contact.trim() } : {}) } }),
    onSuccess: () => { toast.success("已提交，审阅员会尽快核实"); setContent(""); setContact(""); setLicense(""); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "提交失败"),
  });
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">法律声明与隐私说明</h1>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">一、数据来源</h2>
        <p>本站数据来源于<a className="text-primary underline" href="https://data.zjzwfw.gov.cn" target="_blank" rel="noreferrer">浙江省公共数据开放平台</a>，按平台开放协议下载和使用，每个数据集均标注原数据集名称和下载日期。数据为历史记录，不是实时监控；标为「示例数据」的内容为演示用合成数据，不是平台数据。</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">二、用途与性质</h2>
        <p>本站用于中小学校园食堂食品安全课题研究和风险线索提示。系统给出的灯号、风险分、对账结果只是线索，不是行政处罚或认定结论，不作为任何执法依据；所有异常需经人工复核。</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">三、个人信息保护</h2>
        <p>依照《个人信息保护法》《数据安全法》《网络安全法》《未成年人保护法》，本站遵循最小必要原则：不收集学生个人信息；导入时自动去除手机号、身份证号等个人信息，晨检只保留汇总；资金流水的付款方、票据号等敏感字段加密存储，页面只显示脱敏结果。全站通过加密连接（HTTPS）传输。</p>
        <p>访客浏览无需注册。审阅员账号仅保存登录邮箱，用于记录审阅操作。纠错申诉留下的联系方式加密保存，仅用于回复本次申诉。</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">四、AI 生成内容</h2>
        <p>依照《生成式人工智能服务管理暂行办法》，AI 对话中的回答均标注「由 AI 生成，仅供参考」。AI 只解释系统算出的数字并注明出处，不编造数据、不做定性判断。</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">五、人工审阅与留痕</h2>
        <p>新导入数据经审阅员核对通过后才参与计算；风险线索由审阅员复核并给出结论；导入、删除、阈值修改、审阅结论均记录操作日志。</p>
      </section>
      <section id="correction" className="space-y-3 rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">数据纠错与申诉</h2>
        <p className="text-muted-foreground">学校、食堂或家长发现数据有误，可在这里提交，审阅员核实后处理。请勿填写他人的个人信息。</p>
        <Input placeholder="食堂许可证编号（可不填）" value={license} onChange={(e) => setLicense(e.target.value)} />
        <Textarea placeholder="哪里有误、正确情况是什么（至少 5 个字）" value={content} onChange={(e) => setContent(e.target.value)} rows={4} />
        <Input placeholder="联系方式（可不填，加密保存）" value={contact} onChange={(e) => setContact(e.target.value)} />
        <Button disabled={content.trim().length < 5 || m.isPending} onClick={() => m.mutate()}>提交</Button>
      </section>
    </main>
  );
}
