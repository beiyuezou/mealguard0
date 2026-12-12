import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { submitCorrection } from "@/lib/review.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      { title: "法律声明与隐私说明 · MealSafe" },
      { name: "description", content: "数据来源、使用目的、个人信息保护、AI 生成内容标识与数据纠错渠道。" },
      { property: "og:title", content: "法律声明与隐私说明 · MealSafe" },
      { property: "og:description", content: "数据来源、隐私保护与纠错渠道" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LegalPage,
});

function LegalPage() {
  const { t } = useLanguage();
  const send = useServerFn(submitCorrection);
  const [license, setLicense] = useState("");
  const [content, setContent] = useState("");
  const [contact, setContact] = useState("");
  const m = useMutation({
    mutationFn: () => send({ data: { content, ...(license.trim() ? { license: license.trim().toUpperCase() } : {}), ...(contact.trim() ? { contact: contact.trim() } : {}) } }),
    onSuccess: () => { toast.success(t("已提交，审阅员会尽快核实", "Submitted; a reviewer will check it soon")); setContent(""); setContact(""); setLicense(""); },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("提交失败", "Submit failed")),
  });
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">{t("法律声明与隐私说明", "Legal notice & privacy")}</h1>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">{t("一、数据来源", "1. Data sources")}</h2>
        <p>{t("本站数据来源于", "Data on this site comes from the ")}<a className="text-primary underline" href="https://data.zjzwfw.gov.cn" target="_blank" rel="noreferrer">{t("浙江省公共数据开放平台", "Zhejiang Public Data Open Platform")}</a>{t("，按平台开放协议下载和使用，每个数据集均标注原数据集名称和下载日期。数据为历史记录，不是实时监控；标为「示例数据」的内容为演示用合成数据，不是平台数据。", ", downloaded and used under the platform's open-data terms; each dataset is labelled with its original name and download date. Data is historical, not live monitoring. Content marked \"Sample data\" is synthetic demo data, not platform data.")}</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">{t("二、用途与性质", "2. Purpose and nature")}</h2>
        <p>{t("本站用于中小学校园食堂食品安全课题研究和风险线索提示。系统给出的灯号、风险分、对账结果只是线索，不是行政处罚或认定结论，不作为任何执法依据；所有异常需经人工复核。", "This site supports research on school canteen food safety and points out risk leads. Lights, risk scores and reconciliation results are leads only — not administrative penalties or findings, and not a basis for enforcement. Every anomaly needs human review.")}</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">{t("三、个人信息保护", "3. Personal information protection")}</h2>
        <p>{t("依照《个人信息保护法》《数据安全法》《网络安全法》《未成年人保护法》，本站遵循最小必要原则：不收集学生个人信息；导入时自动去除手机号、身份证号等个人信息，晨检只保留汇总；资金流水的付款方、票据号等敏感字段加密存储，页面只显示脱敏结果。全站通过加密连接（HTTPS）传输。", "Under China's Personal Information Protection Law, Data Security Law, Cybersecurity Law and Minors Protection Law, the site collects only what is necessary: no student personal data; phone and ID numbers are removed on import and health checks are kept as summaries; sensitive fund-flow fields such as payer and bill number are stored encrypted and shown masked. All traffic uses HTTPS.")}</p>
        <p>{t("访客浏览无需注册。审阅员账号仅保存登录邮箱，用于记录审阅操作。纠错申诉留下的联系方式加密保存，仅用于回复本次申诉。", "Visitors need no account. Reviewer accounts store only the sign-in email, to record review actions. Contact details left with a correction request are encrypted and used only to reply to it.")}</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">{t("四、AI 生成内容", "4. AI-generated content")}</h2>
        <p>{t("依照《生成式人工智能服务管理暂行办法》，AI 对话中的回答均标注「由 AI 生成，仅供参考」。AI 只解释系统算出的数字并注明出处，不编造数据、不做定性判断。", "Under the Interim Measures for Generative AI Services, every AI answer is labelled \"AI-generated, for reference only\". The AI only explains numbers the system computed, cites sources, never invents data and makes no judgments of guilt.")}</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold">{t("五、人工审阅与留痕", "5. Human review and audit trail")}</h2>
        <p>{t("新导入数据经审阅员核对通过后才参与计算；风险线索由审阅员复核并给出结论；导入、删除、阈值修改、审阅结论均记录操作日志。", "New imports count only after a reviewer approves them; reviewers check risk leads and record conclusions; imports, deletions, threshold changes and review conclusions are all logged.")}</p>
      </section>
      <section id="correction" className="space-y-3 rounded-xl bg-card shadow-card p-5">
        <h2 className="text-base font-semibold">{t("数据纠错与申诉", "Data corrections & appeals")}</h2>
        <p className="text-muted-foreground">{t("学校、食堂或家长发现数据有误，可在这里提交，审阅员核实后处理。请勿填写他人的个人信息。", "Schools, canteens or parents who find an error can report it here; a reviewer will check it. Do not include other people's personal information.")}</p>
        <Input placeholder={t("食堂许可证编号（可不填）", "Canteen licence number (optional)")} value={license} onChange={(e) => setLicense(e.target.value)} />
        <Textarea placeholder={t("哪里有误、正确情况是什么（至少 5 个字）", "What is wrong and what is correct (at least 5 characters)")} value={content} onChange={(e) => setContent(e.target.value)} rows={4} />
        <Input placeholder={t("联系方式（可不填，加密保存）", "Contact (optional, stored encrypted)")} value={contact} onChange={(e) => setContact(e.target.value)} />
        <Button disabled={content.trim().length < 5 || m.isPending} onClick={() => m.mutate()}>{t("提交", "Submit")}</Button>
      </section>
    </main>
  );
}
