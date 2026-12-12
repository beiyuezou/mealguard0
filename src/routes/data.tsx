import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { Trash2, Upload } from "lucide-react";
import { createDataset, deleteDataset, finalizeDataset, insertBatch, listDatasets, type ImportReport } from "@/lib/datasets.functions";
import { LICENSE_RE, TABLES, inferCheckSource, isDeletedStatus, inferTable, parseDate, isBlank, cityFromFileName, REGION_CODES, type FieldDef, type TableType } from "@/lib/schema";
import { SampleBadge } from "@/components/checkup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@tanstack/react-router";
import { useRoles } from "@/hooks/use-roles";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/components/language-provider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const datasetsQuery = queryOptions({ queryKey: ["datasets"], queryFn: () => listDatasets() });
import { StatusMessage } from "@/components/status-message";

export const Route = createFileRoute("/data")({
  loader: ({ context }) => context.queryClient.ensureQueryData(datasetsQuery),
  head: () => ({
    meta: [
      { title: "数据管理 · MealSafe" },
      { name: "description", content: "上传浙江公共数据开放平台下载的校园食堂 CSV，并把列对应到标准字段。" },
      { property: "og:title", content: "数据管理 · MealSafe" },
      { property: "og:description", content: "上传校园食堂 CSV 数据" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DataPage,
  errorComponent: () => <StatusMessage zh="数据列表加载失败" en="Dataset list failed to load" />,
  notFoundComponent: () => <StatusMessage zh="未找到" en="Not found" />,
});


const NONE = "__none";
const BATCH = 2000;

function guess(fd: FieldDef, headers: string[]): string {
  for (const al of fd.aliases ?? []) {
    const exact = headers.find((h) => h.trim() === al);
    if (exact) return exact;
  }
  for (const al of fd.aliases ?? []) {
    const part = headers.find((h) => h.includes(al));
    if (part) return part;
  }
  return NONE;
}

/** 平台导出的 CSV 可能是 GBK 编码：先按 UTF-8 严格解码，失败则用 GB18030 */
async function detectEncoding(f: File): Promise<string> {
  const buf = await f.slice(0, 256 * 1024).arrayBuffer();
  const b = new Uint8Array(buf);
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return "UTF-8";
  try {
    // stream: true 让截断在末尾的半个汉字不报错
    new TextDecoder("utf-8", { fatal: true }).decode(buf, { stream: true });
    return "UTF-8";
  } catch {
    return "GB18030";
  }
}

function DataPage() {
  const { t: tr, language } = useLanguage();
  const { data: datasets } = useSuspenseQuery(datasetsQuery);
  const qc = useQueryClient();
  const [tableType, setTableType] = useState<TableType>("retention");
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<{ rows: number; done: boolean } | null>(null);
  const create = useServerFn(createDataset);
  const insert = useServerFn(insertBatch);
  const finalize = useServerFn(finalizeDataset);
  const del = useServerFn(deleteDataset);
  const table = TABLES.find((t) => t.type === tableType)!;

  const [encoding, setEncoding] = useState("UTF-8");
  const [city, setCity] = useState<string>(NONE);
  const [sourceName, setSourceName] = useState("");
  const [downloadedOn, setDownloadedOn] = useState("");
  const { roles, ready } = useRoles();
  const canEdit = !!roles?.reviewer;
  const pickFile = async (f: File | null) => {
    setFile(f);
    setProgress(null);
    if (!f) return;
    setCity(cityFromFileName(f.name) ?? NONE);
    setSourceName(f.name.replace(/\.csv$/i, ""));
    const enc = await detectEncoding(f);
    setEncoding(enc);
    Papa.parse<Record<string, string>>(f, {
      header: true,
      encoding: enc,
      preview: 5,
      skipEmptyLines: true,
      complete: (r) => {
        const hs = r.meta.fields ?? [];
        setHeaders(hs);
        setPreview(r.data);
        const t = inferTable(hs) ?? tableType;
        setTableType(t);
        const def = TABLES.find((x) => x.type === t)!;
        setMapping(Object.fromEntries(def.fields.map((fd) => [fd.key, guess(fd, hs)])));
      },
    });
  };

  const changeTable = (t: TableType) => {
    setTableType(t);
    const def = TABLES.find((x) => x.type === t)!;
    setMapping(Object.fromEntries(def.fields.map((fd) => [fd.key, guess(fd, headers)])));
  };

  const missingRequired = table.fields.filter((f) => f.required && (!mapping[f.key] || mapping[f.key] === NONE));

  const runImport = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error(tr("请先选择文件", "Choose a file first"));
      const used = Object.fromEntries(Object.entries(mapping).filter(([, v]) => v && v !== NONE));
      const { id } = await create({ data: { tableType, fileName: file.name, mapping: used, ...(sourceName.trim() ? { sourceName: sourceName.trim() } : {}), ...(downloadedOn ? { downloadedOn } : {}) } });
      let rows = 0, linked = 0;
      let dateFrom: string | null = null, dateTo: string | null = null;
      const nulls: Record<string, number> = Object.fromEntries(Object.keys(used).map((k) => [k, 0]));
      let batch: Record<string, string | null>[] = [];
      const autoSource = inferCheckSource(headers);
      setProgress({ rows: 0, done: false });
      // 整个文件先按检测到的编码解码，避免分块读取时编码错乱
      const text = new TextDecoder(encoding === "UTF-8" ? "utf-8" : "gb18030").decode(await file.arrayBuffer()).replace(/^\uFEFF/, "");
      await new Promise<void>((resolve, reject) => {
        Papa.parse<Record<string, string>>(text, {
          header: true,
          skipEmptyLines: true,
          chunkSize: 1024 * 512,
          chunk: (res: Papa.ParseResult<Record<string, string>>, parser: Papa.Parser) => {
            parser.pause();
            for (const raw of res.data) {
              const row: Record<string, string | null> = {};
              for (const [k, col] of Object.entries(used)) {
                const r0 = raw[col]?.trim() ?? "";
                const v = isBlank(r0) ? "" : r0;
                row[k] = v || null;
                if (!v) nulls[k] = (nulls[k] ?? 0) + 1;
              }
              if (!row["region"] && city !== NONE) row["region"] = city;
              if (row["license"]) row["license"] = row["license"].toUpperCase();
              if (tableType === "check" && !row["source"]) row["source"] = autoSource;
              rows++;
              if (row["license"] && LICENSE_RE.test(row["license"]) && !isDeletedStatus(row["status"])) linked++;
              const d = parseDate(row[table.dateField]);
              if (d) {
                if (!dateFrom || d < dateFrom) dateFrom = d;
                if (!dateTo || d > dateTo) dateTo = d;
              }
              batch.push(row);
            }
            const flush = async () => {
              while (batch.length) {
                const part = batch.slice(0, BATCH);
                batch = batch.slice(BATCH);
                await insert({ data: { datasetId: id, tableType, rows: part } });
              }
            };
            // Papa 在最后一块暂停后不会再触发 complete，所以在这里判断是否读完
            const finished = (parser as unknown as { streamer?: { _finished?: boolean } }).streamer?._finished === true;
            flush().then(() => { setProgress({ rows, done: false }); if (finished) resolve(); else parser.resume(); }, (e) => { parser.abort(); reject(e); });
          },
          complete: () => resolve(),
          error: (e: Error) => reject(e),
        });
      });
      const report: ImportReport = {
        rows, linked, linkRate: rows ? linked / rows : 0, dateFrom, dateTo,
        fields: Object.entries(used).map(([field, column]) => ({ field, column, nullRate: rows ? (nulls[field] ?? 0) / rows : 0 })),
      };
      await finalize({ data: { datasetId: id, rowCount: linked, report } });
      setProgress({ rows, done: true });
      return report;
    },
    onSuccess: async (r) => {
      toast.success(tr(`导入完成：${r.rows} 行，可关联 ${(r.linkRate * 100).toFixed(1)}%。审阅员审阅通过后才参与体检。`, `Imported ${r.rows} rows, ${(r.linkRate * 100).toFixed(1)}% linkable. It counts once a reviewer approves it.`));
      setFile(null); setHeaders([]); setPreview([]);
      await qc.invalidateQueries();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("导入失败", "Import failed")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: async () => { toast.success(tr("已删除，指标已重新计算", "Deleted; metrics recomputed")); await qc.invalidateQueries(); },
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">{tr("数据管理", "Data management")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{tr("上传从浙江公共数据开放平台下载的 CSV，选择它属于哪张表，再把列对应到标准字段。各表通过食品经营许可证编号关联到同一家食堂。新导入的数据需审阅员在「审阅」页核对通过后，才参与体检计算。", "Upload a CSV downloaded from the Zhejiang Public Data Open Platform, choose which table it is, then map its columns to standard fields. Tables link to the same canteen by food business licence number. New imports count only after a reviewer approves them on the Review page.")}</p>
      {ready && !canEdit && (
        <p className="mt-4 rounded-lg border border-status-yellow/40 bg-status-yellow/10 px-4 py-3 text-sm">{tr("导入和删除数据需要审阅员账号。", "Importing and deleting data needs a reviewer account. ")}<Link to="/auth" className="font-medium text-primary underline">{tr("登录", "Sign in")}</Link></p>
      )}

      <section className="mt-6 rounded-xl bg-card shadow-card p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{tr("这份文件属于哪张表", "Which table is this file")}</span>
            <Select value={tableType} onValueChange={(v) => changeTable(v as TableType)}>
              <SelectTrigger aria-label={tr("表类型", "Table type")}><SelectValue /></SelectTrigger>
              <SelectContent>{TABLES.map((t) => <SelectItem key={t.type} value={t.type}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{tr("这份文件属于哪个城市（没有行政区划代码时使用）", "Which city (used when there is no division code)")}</span>
            <Select value={city} onValueChange={setCity}>
              <SelectTrigger aria-label={tr("所属城市", "City")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{tr("不指定", "Not specified")}</SelectItem>
                {Object.values(REGION_CODES).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{tr("平台上的数据集名称（来源）", "Dataset name on the platform (source)")}</span>
            <Input value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder={tr("如：金华市校园食堂监督抽检", "e.g. Jinhua school canteen inspections")} />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{tr("下载日期", "Download date")}</span>
            <Input type="date" value={downloadedOn} onChange={(e) => setDownloadedOn(e.target.value)} />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{tr("CSV 文件（UTF-8）", "CSV file (UTF-8)")}</span>
            <input type="file" accept=".csv,text/csv" onChange={(e) => void pickFile(e.target.files?.[0] ?? null)} className="block w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm file:mr-3 file:rounded file:border-0 file:bg-accent file:px-3 file:py-1 file:text-accent-foreground" aria-label={tr("选择 CSV 文件", "Choose CSV file")} />
          </label>
        </div>

        {headers.length > 0 && (
          <>
            <h2 className="mt-6 mb-1 font-semibold">{tr("列对应", "Column mapping")}</h2>
            <p className="mb-3 text-xs text-muted-foreground">{tr(`已按平台字段名自动对应并识别表类型（文件编码：${encoding}）。行政区划代码会自动换成地市；数据状态为删除/作废的行不导入。`, `Columns and table type were matched from platform field names (encoding: ${encoding}). Division codes become cities; deleted/void rows are skipped.`)}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {table.fields.map((f) => (
                <label key={f.key} className="space-y-1 text-sm">
                  <span className="text-muted-foreground">{f.label}{f.required && <span className="text-destructive"> *</span>}</span>
                  <Select value={mapping[f.key] ?? NONE} onValueChange={(v) => setMapping((m) => ({ ...m, [f.key]: v }))}>
                    <SelectTrigger aria-label={f.label}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{tr("（不导入）", "(skip)")}</SelectItem>
                      {headers.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
              ))}
            </div>
            <div className="mt-5 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="bg-muted/60"><tr>{headers.map((h) => <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>{preview.map((r, i) => <tr key={i} className="border-t border-border">{headers.map((h) => <td key={h} className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{r[h]}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button onClick={() => runImport.mutate()} disabled={!canEdit || runImport.isPending || missingRequired.length > 0}><Upload className="size-4" />{tr("开始导入", "Start import")}</Button>
              {missingRequired.length > 0 && <span className="text-sm text-destructive">{tr("还需对应：", "Still to map: ")}{missingRequired.map((f) => f.label).join("、")}</span>}
            </div>
          </>
        )}
        {progress && (
          <div className="mt-4 space-y-1.5">
            <Progress value={progress.done ? 100 : Math.min(95, file ? (progress.rows * 100) / Math.max(1, file.size / 120) : 0)} />
            <p className="num text-xs text-muted-foreground">{progress.done ? tr("导入完成，体检指标已重新计算", "Import complete; metrics recomputed") : tr(`已写入 ${progress.rows} 行…（大文件需要几分钟，请勿关闭页面）`, `${progress.rows} rows written… (large files take minutes; keep this page open)`)}</p>
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 font-semibold">{tr("已导入的数据", "Imported data")}</h2>
        <div className="space-y-3">
          {datasets.map((d) => {
            const r = d.report;
            return (
              <div key={d.id} className="rounded-xl bg-card shadow-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-medium">{TABLES.find((t) => t.type === d.table_type)?.label ?? d.table_type}{d.is_sample && <SampleBadge />}{d.status !== "done" && <span className="text-xs text-status-yellow">{tr("未完成", "Incomplete")}</span>}{d.status === "done" && <span className={`text-xs ${d.review_status === "approved" ? "text-status-green" : d.review_status === "rejected" ? "text-destructive" : "text-status-yellow"}`}>{d.review_status === "approved" ? tr("已审阅", "Approved") : d.review_status === "rejected" ? tr("已驳回", "Rejected") : tr("待审阅", "Pending review")}</span>}</div>
                    <div className="truncate text-xs text-muted-foreground">{d.source_platform} · {d.source_name ?? d.file_name}{d.downloaded_on ? ` · ${tr("下载于", "downloaded")} ${d.downloaded_on}` : ""} · {new Date(d.created_at).toLocaleString(language === "en" ? "en-US" : "zh-CN")}</div>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => remove.mutate(d.id)} disabled={!canEdit || remove.isPending} aria-label={tr("删除数据集", "Delete dataset")}><Trash2 className="size-4" /></Button>
                </div>
                <div className="num mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <span>{tr("有效行数（可关联且未删除） ", "Valid rows (linkable, not deleted) ")}<b>{d.row_count}</b></span>
                  {r && "rows" in r && <>
                    <span>{tr("原始行数 ", "Raw rows ")}<b>{r.rows}</b></span>
                    <span>{tr("可关联许可证 ", "Linkable licences ")}<b>{(r.linkRate * 100).toFixed(1)}%</b></span>
                    <span>{tr("时间范围 ", "Date range ")}<b>{r.dateFrom ?? "—"} {tr("至", "to")} {r.dateTo ?? "—"}</b></span>
                  </>}
                </div>
                {r && "fields" in r && r.fields.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    {r.fields.map((f) => <span key={f.field} className="rounded bg-muted px-2 py-0.5 text-muted-foreground">{f.column} → {TABLES.find((t) => t.type === d.table_type)?.fields.find((x) => x.key === f.field)?.label ?? f.field} · {tr("空值", "blank")} {(f.nullRate * 100).toFixed(1)}%</span>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
