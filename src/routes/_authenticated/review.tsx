import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { getReviewQueue, grantReviewer, resolveCorrection, reviewDataset } from "@/lib/review.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/review")({
  head: () => ({
    meta: [
      { title: "审阅工作台 · 食堂体检官" },
      { name: "description", content: "审阅新导入的数据集、处理数据纠错申诉、查看操作日志。" },
      { property: "og:title", content: "审阅工作台 · 食堂体检官" },
      { property: "og:description", content: "人工审阅工作台" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReviewPage,
});

const pct = (v: number | undefined) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`);

function ReviewPage() {
  const qc = useQueryClient();
  const load = useServerFn(getReviewQueue);
  const q = useQuery({ queryKey: ["review-queue"], queryFn: () => load(), retry: false });
  const rd = useServerFn(reviewDataset);
  const rc = useServerFn(resolveCorrection);
  const gr = useServerFn(grantReviewer);
  const done = async (msg: string) => { toast.success(msg); await qc.invalidateQueries(); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "操作失败");
  const mDs = useMutation({ mutationFn: (v: { id: string; decision: "approved" | "rejected" }) => rd({ data: v }), onSuccess: () => done("已保存审阅结果，体检指标已重新计算"), onError: fail });
  const mCor = useMutation({ mutationFn: (v: { id: string; status: "accepted" | "rejected"; resolution: string }) => rc({ data: v }), onSuccess: () => done("申诉已处理"), onError: fail });
  const mGr = useMutation({ mutationFn: (email: string) => gr({ data: { email } }), onSuccess: (r) => (r.ok ? done(r.message) : toast.error(r.message)), onError: fail });
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  if (q.isLoading) return <main className="mx-auto max-w-6xl px-4 py-8 text-muted-foreground">加载中…</main>;
  if (q.error || !q.data) return <main className="mx-auto max-w-6xl px-4 py-8"><h1 className="text-2xl font-semibold">审阅工作台</h1><p className="mt-3 text-muted-foreground">{q.error instanceof Error && q.error.message.includes("审阅员") ? "当前账号还没有审阅员权限，请联系管理员授予。" : "加载失败，请刷新重试。"}</p></main>;
  const d = q.data;
  const pending = d.datasets.filter((x) => x.review_status === "pending");

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">审阅工作台</h1>
        <p className="mt-1 text-sm text-muted-foreground">新导入的数据经审阅通过才参与体检；风险线索在「监管看板」逐家复核；所有操作留痕。</p>
      </div>

      <section>
        <h2 className="font-semibold">数据集审阅（待审 {pending.length}）</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2">数据集</th><th className="px-3 py-2">来源</th><th className="px-3 py-2 text-right">行数</th><th className="px-3 py-2 text-right">关联率</th><th className="px-3 py-2">时间范围</th><th className="px-4 py-2">审阅</th></tr></thead>
            <tbody>
              {d.datasets.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">暂无数据集</td></tr>}
              {d.datasets.map((x) => (
                <tr key={x.id} className="border-t border-border align-top">
                  <td className="px-4 py-2"><div className="font-medium">{x.source_name ?? x.file_name}</div><div className="text-xs text-muted-foreground">{x.table_type}</div></td>
                  <td className="px-3 py-2 text-xs">{x.source_platform}{x.downloaded_on ? <div className="text-muted-foreground">下载于 {x.downloaded_on}</div> : null}</td>
                  <td className="num px-3 py-2 text-right">{x.row_count}</td>
                  <td className="num px-3 py-2 text-right">{pct(x.report?.linkRate)}</td>
                  <td className="px-3 py-2 text-xs">{x.report?.dateFrom ?? "—"} 至 {x.report?.dateTo ?? "—"}</td>
                  <td className="px-4 py-2">
                    {x.review_status === "pending" ? (
                      <div className="flex gap-2">
                        <Button size="sm" disabled={mDs.isPending} onClick={() => mDs.mutate({ id: x.id, decision: "approved" })}>通过</Button>
                        <Button size="sm" variant="outline" disabled={mDs.isPending} onClick={() => mDs.mutate({ id: x.id, decision: "rejected" })}>驳回</Button>
                      </div>
                    ) : (
                      <div className="text-xs"><span className={x.review_status === "approved" ? "text-status-green" : "text-destructive"}>{x.review_status === "approved" ? "已通过" : "已驳回"}</span>{x.reviewed_by && <div className="text-muted-foreground">{x.reviewed_by}</div>}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="font-semibold">数据纠错申诉</h2>
        <div className="mt-3 space-y-3">
          {d.corrections.length === 0 && <p className="text-sm text-muted-foreground">暂无申诉</p>}
          {d.corrections.map((c) => (
            <div key={c.id} className="rounded-xl border border-border bg-card p-4 text-sm">
              <div className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString("zh-CN")} · {c.license ?? "未指定食堂"}{c.month ? ` · ${c.month.slice(0, 7)}` : ""}{c.contact ? ` · 联系方式 ${c.contact}` : ""}</div>
              <p className="mt-1 whitespace-pre-wrap">{c.content}</p>
              {c.status === "pending" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input className="min-w-0 flex-1" placeholder="处理说明（必填）" value={notes[c.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [c.id]: e.target.value }))} />
                  <Button size="sm" disabled={!notes[c.id]?.trim() || mCor.isPending} onClick={() => mCor.mutate({ id: c.id, status: "accepted", resolution: notes[c.id] ?? "" })}>采纳</Button>
                  <Button size="sm" variant="outline" disabled={!notes[c.id]?.trim() || mCor.isPending} onClick={() => mCor.mutate({ id: c.id, status: "rejected", resolution: notes[c.id] ?? "" })}>不采纳</Button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">{c.status === "accepted" ? "已采纳" : "未采纳"}：{c.resolution}（{c.reviewer}）</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {d.roles.admin && (
        <section>
          <h2 className="font-semibold">授予审阅员权限</h2>
          <div className="mt-3 flex max-w-md gap-2">
            <Input type="email" placeholder="对方注册时用的邮箱" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button disabled={!email || mGr.isPending} onClick={() => mGr.mutate(email)}>授予</Button>
          </div>
        </section>
      )}

      <section>
        <h2 className="font-semibold">操作日志（最近 50 条）</h2>
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card text-sm">
          {d.logs.length === 0 && <li className="px-4 py-3 text-muted-foreground">暂无记录</li>}
          {d.logs.map((l, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-2"><span className="min-w-0 truncate">{l.action}{l.target ? ` · ${l.target}` : ""}</span><span className="text-xs text-muted-foreground">{l.actor} · {new Date(l.at).toLocaleString("zh-CN")}</span></li>
          ))}
        </ul>
      </section>
    </main>
  );
}
