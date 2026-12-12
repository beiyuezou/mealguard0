# MealSafe：接入 Relate 关系图、更新 README、全站中英文

## 1. 接入 Relate（嵌入式 Cypher 图数据库）

选用模式：**单个文件**（`graph/mealsafe.rl`），网页内用同一份图在**内存**中运行做展示。
原因：单文件可随仓库提交、可审阅、可被 CLI / MCP 只读查询；网站部署环境无法写本地文件，所以网页端加载导出的 Cypher 种子到内存，只读展示。

图模型（只放系统已算出的汇总，不放原始记录与个人信息）：
```text
(:City)<-[:IN_CITY]-(:Canteen {license})-[:HAS_CHECKUP]->(:Checkup {month, light, risk_score})
(:Checkup)-[:MEASURES {value, light}]->(:Metric {key, label})
(:Metric)-[:FROM_TABLE]->(:Dataset {name, source:"浙江省公共数据开放平台"})
(:Canteen)-[:BUYS_FROM]->(:Supplier)          // 索票索证聚合
(:Rule {钱菜一致|支出与供餐一致|批次不断链})-[:USES]->(:Metric|:Dataset)
```

用户可见：
- 新页面「关系图」（左侧竖栏新入口）：选一家食堂/月份，看指标—数据表—供应商—对账规则的关系网络；点节点看数值和出处；灰色表示未接入。
- AI 助手新增只读工具 `graph_relations`：回答"这个红灯受哪些数据影响""哪些食堂共用同一供应商"，结果仍来自系统数字。

## 2. README 按模板重写
项目名称 MealSafe、应用场景、Relate 使用方式（单文件 + 原因 + 图模型）、设置运行（安装 relate、`bun install`、导出图、只读查询示例）、数据存储位置（`graph/mealsafe.rl`、`graph/mealsafe.cypher`）。

## 3. 改名与全站中英文
- 项目、标题、页脚、登录页、打印报告中的「食堂体检官」→ MealSafe（中文界面可显示「MealSafe 食堂体检官」副标题）。
- 右上角切换后，所有页面（总览、档案、家长/监管看板、数据管理、审阅、设置、法律、登录、对话）的界面文字一起切换；AI 回答按当前语言作答。
- 原始数据（食堂名、表名字段值）和计算结果不翻译。

## 技术细节
- 第一步验证：在沙箱按上传指南分步安装 relate CLI（下载→阅读→执行），确认 `relate --version`；验证 `@relate/relate-wasm` 能在 Vite 中加载（wasm 放 `public/relate/`，模块 worker）。若 WASM 在预览不可用，网页端退回用服务器返回的同一关系数据渲染，图文件仍由 CLI 维护。
- `scripts/export-graph.ts`：从 `monthly_metrics` + 数据集元信息生成 `graph/mealsafe.cypher`，再用 `relate --database graph/mealsafe.rl` 在事务中导入并核对节点/关系数。
- 服务器函数 `getGraphSeed()` 返回同一结构供网页 worker 内存导入；查询全部带参数与 LIMIT。
- 语言：所有路由/组件改用 `useLanguage().t()`；`/api/chat` 接收 language，系统提示追加"用英文回答"。
- 更新 AGENTS.md 与项目名记忆。
