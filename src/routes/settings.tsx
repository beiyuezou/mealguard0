import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { getSettings, saveSettings } from "@/lib/data.functions";
import { DEFAULT_THRESHOLDS, type Thresholds } from "@/lib/scoring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";

const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: () => getSettings() });
import { StatusMessage } from "@/components/status-message";

export const Route = createFileRoute("/settings")({
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery),
  head: () => ({
    meta: [
      { title: "设置 · MealSafe" },
      { name: "description", content: "调整体检指标的红黄灯阈值与风险分口径。" },
      { property: "og:title", content: "设置 · MealSafe" },
      { property: "og:description", content: "调整体检阈值" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
  errorComponent: () => <StatusMessage zh="设置加载失败" en="Settings failed to load" />,
  notFoundComponent: () => <StatusMessage zh="未找到" en="Not found" />,
});


const FIELDS: { key: keyof Thresholds; label: string; hint: string; en: string; hintEn: string; percent?: boolean }[] = [
  { key: "retentionHours", label: "留样时长标准（小时）", hint: "销样 − 留样 ≥ 该值才算达标", en: "Retention standard (hours)", hintEn: "Disposal − retention must be at least this" },
  { key: "redCoverage", label: "覆盖率红线", hint: "覆盖率低于此值为红灯", en: "Coverage red line", hintEn: "Coverage below this is red", percent: true },
  { key: "quartile", label: "黄灯分位", hint: "低于同地区该分位为黄灯（默认下四分位 25%）", en: "Yellow percentile", hintEn: "Below this regional percentile is yellow (default 25%)", percent: true },
  { key: "declineMonths", label: "连续下降月数", hint: "连续下降这么多个月为红灯", en: "Months of decline", hintEn: "This many consecutive declining months is red" },
  { key: "minDrop", label: "每月最小降幅", hint: "降幅超过该值才算「下降」，避免小波动误判", en: "Minimum monthly drop", hintEn: "Only drops larger than this count, to ignore small swings", percent: true },
  { key: "redPoints", label: "每个红灯分值", hint: "风险分 = 红灯数 × 该值 + 黄灯数 × 黄灯分值", en: "Points per red light", hintEn: "Risk score = reds × this + yellows × yellow points" },
  { key: "yellowPoints", label: "每个黄灯分值", hint: "", en: "Points per yellow light", hintEn: "" },
  { key: "cap", label: "风险分上限", hint: "", en: "Risk score cap", hintEn: "" },
  { key: "gapRate", label: "钱菜差值率阈值（建议初值，待校准）", hint: "差值率超过该值标「有票无款 / 有款无票」，转人工核", en: "Payment gap threshold (suggested, to calibrate)", hintEn: "Above this, flag invoice/payment mismatch for human review", percent: true },
  { key: "perCapitaQuartile", label: "人均餐费 / 泔水分位（建议初值，待校准）", hint: "跳出该食堂近 12 个月的上下该分位即标记异常", en: "Meal cost / waste percentile (suggested, to calibrate)", hintEn: "Outside this canteen's 12-month range at this percentile is flagged", percent: true },
];

function SettingsPage() {
  const { t: tr } = useLanguage();
  const { data } = useSuspenseQuery(settingsQuery);
  const [form, setForm] = useState<Thresholds>(data);
  const save = useServerFn(saveSettings);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (t: Thresholds) => save({ data: t }),
    onSuccess: async () => { toast.success(tr("已保存，体检结果已按新口径更新", "Saved; results now use the new settings")); await qc.invalidateQueries(); },
    onError: () => toast.error(tr("保存失败，请检查数值", "Save failed, check the values")),
  });
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">{tr("体检口径设置", "Checkup settings")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{tr("调整后，总览、档案与 AI 回答都会按新口径计算。", "After changes, the overview, records and AI answers use the new settings.")}</p>
      <form className="mt-6 space-y-4 rounded-xl bg-card shadow-card p-5" onSubmit={(e) => { e.preventDefault(); m.mutate(form); }}>
        {FIELDS.map((f) => (
          <label key={f.key} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px] sm:items-center">
            <span className="min-w-0"><span className="block text-sm font-medium">{tr(f.label, f.en)}</span>{f.hint && <span className="block text-xs text-muted-foreground">{tr(f.hint, f.hintEn)}</span>}</span>
            <div className="flex items-center gap-2">
              <Input type="number" step="any" className="num" aria-label={tr(f.label, f.en)}
                value={f.percent ? Math.round(form[f.key] * 1000) / 10 : form[f.key]}
                onChange={(e) => { const v = Number(e.target.value); setForm((x) => ({ ...x, [f.key]: f.percent ? v / 100 : v })); }} />
              {f.percent && <span className="text-sm text-muted-foreground">%</span>}
            </div>
          </label>
        ))}
        <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={m.isPending}>{tr("保存", "Save")}</Button>
          <Button type="button" variant="outline" onClick={() => setForm(DEFAULT_THRESHOLDS)}>{tr("恢复默认", "Restore defaults")}</Button>
        </div>
      </form>
    </main>
  );
}
