<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (MealSafe / 食堂体检官)
- UI language uses the root `LanguageProvider` and explicit Chinese/English text pairs; never translate raw records or change server computations. Default to Chinese for identical SSR and hydration output.
- Shared board navigation and the floating AI entry live in `workspace-navigation.tsx`, mounted around the root outlet; preserve the existing board/chat routes and auth checks because this is presentation-only navigation.
- All metric math, lights and risk scores live in `src/lib/scoring.ts` (pure, unit-tested); the AI never computes numbers — it only explains tool results. Why: the brief forbids invented numbers.
- Raw CSV rows go into `rec_*` tables keyed by license number; `recompute_metrics_hours()` rebuilds `monthly_metrics` after every import/delete/hours change. Pages and AI tools read only the aggregate. Why: datasets may reach millions of rows.
- Lights are computed at read time from `monthly_metrics` + `app_settings.thresholds`, so threshold edits (except retention hours) need no recompute.
- Visitors browse without sign-in; all data tables stay RLS-locked and are read via server functions with the admin client. Every write (import, delete, thresholds, review) uses `requireSupabaseAuth` + `requireReviewer` (`src/lib/review.server.ts`, roles in `user_roles`, admins are granted by an existing admin (no auto-admin trigger)) and writes `audit_log`. Why: human review must be attributable.
- AI chat: `/api/chat` streams NDJSON (text / tool-start / tool-end / done / error), Responses API with function tools from `src/lib/agent.server.ts`; threads and messages persist in `chat_threads`/`chat_messages`; chat requires sign-in and every thread is scoped to `owner_id`. Why: paid AI and private history.
- Public server fns return only `reviewed` from `review_flags`; notes/conclusions/reviewer go through reviewer-only `getReviewFlags`. Public `listDatasets` omits mapping and reviewer.
- Search params use hand-written validators returning optional keys (zod-adapter typing did not work with zod v4 here).
- Import auto-mapping uses `aliases` in `src/lib/schema.ts`, taken from the real field names in the platform's dataset catalogue; region comes from `机构所在行政区划代码` (first 4 digits → city) because platform tables have no canteen name. Why: real CSVs only carry the licence number and division code.
- A metric whose source table has no records for the canteen's region in the 6-month window is gray "未接入", never red (`coveredMetrics`). Why: 未接入/未见记录 ≠ 未执行.
- The DB rejects DELETE without WHERE; SQL functions must use `where true`.
- Canteen IDs accept JY licences or 18-char credit codes (`LICENSE_RE`); "空"/NULL cells are blank (`isBlank`); a missing region falls back to the city chosen on import. Why: Jinhua check data stores credit codes and no division code.
- The import page decodes the whole CSV with TextDecoder before Papa parses it. Why: FileReader honours a BOM over the given encoding and garbled real files.
- Reconciliation rules (money/spend/batch) are pure functions in `scoring.ts` (`reconcileRules`); `recompute_reconcile()` (called by `recompute_metrics_hours`) fills the reconcile columns of `monthly_metrics`; a rule is gray when its source dataset type is absent (`reconCover`). Why: frame first, light up when restricted data arrives.
- Farm-side tables (`rec_cert_tag`, `rec_znm_promise`) have nullable licence; fund flows without a licence are linked via bill number → `rec_invoice.order_no`.
- Recompute SQL reads `approved_rec_*` views, which only include datasets with `review_status='approved'`; new imports are `pending` until approved on /review. Why: human review before data affects lights.
- Sensitive columns (fund-flow payer/bill_no, meal-fee bill_no, correction contact) are AES-GCM encrypted in `crypto.server.ts` with `DATA_ENC_KEY`; payee stays plain because SQL matches it to invoice suppliers. Why: storage encryption without breaking reconciliation.
- Data source (浙江省公共数据开放平台) is shown in the site footer, AI citations and reports; security headers (HSTS etc.) are set in `src/server.ts`.
- Relate graph: one model in `src/lib/graph.ts` (pure). Repo copy is single-file `graph/mealsafe.rl` + `graph/mealsafe.cypher`, rebuilt by `scripts/export-graph.ts` (no BEGIN/COMMIT — the CLI rejects them; the file is rebuilt fresh). The web app loads the same model into an in-memory Relate WASM store in `public/relate-worker.js` via `useRelate`. Why: Workers have no disk; the graph only presents relations, never computes numbers.
- `public/relate/` is copied from `node_modules/@relate/relate-wasm`; re-copy after upgrading the package. Why: the glue fetches the wasm beside itself and must not be bundled.
- Relate CLI task queries use `./team.rl`, inspect ontology/schema first, bind values with parameters, and use `--read-only --mode envelope` with LIMIT for non-aggregates. Only requested imports/changes may write; preserve existing stores and verify imported counts. Why: protect graph data during agent analysis.
- Student menu (`/board/student`): the AI (`menu.server.ts`) only splits menu text into tagged dishes; every score, share, alert and dinner tip is computed by pure functions in `src/lib/nutrition.ts` (unit-tested), and the page UI lives in `src/components/student-menu.tsx`. Why: the AI never computes numbers.
- `weekly_menus` / `menu_feedback` stay RLS-locked and are read via server functions; analysing a menu needs sign-in, publishing it needs a reviewer and writes `audit_log`, feedback needs sign-in (one row per user per menu) and is only returned as totals. Why: paid AI, attributable publishing, no student PII.
