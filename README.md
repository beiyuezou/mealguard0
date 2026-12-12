# MealSafe
（食堂体检官）把浙江公共数据开放平台的校园食堂记录变成每家食堂的月度"体检"，用 Relate 图数据库呈现指标之间的关系，并由 AI 助手只解释系统算出的数字。

## 应用场景
浙江中小学校园食堂的留样、消毒、温湿度预警、索票索证、溯源等数据分散在十几张表里，单看一张表看不出问题在哪、为什么。MealSafe 按食品经营许可证编号把它们拼成一家食堂一个月的档案，给出红黄绿灯和风险分（风险是线索，不是处罚结论）。

至关重要的关系：
- **指标 → 数据表**：一个红灯来自哪张表；同一张表缺失会同时影响哪些指标（"未接入"不等于"未执行"）。
- **食堂 → 供应商 ← 其他食堂**：共用同一主要供应商的食堂，一处供应问题可能波及多家。
- **对账规则 → 数据表**：钱菜一致、支出与供餐一致、批次不断链分别需要哪些（受限）数据，接入后才能亮灯。
- **食堂 → 城市 / 月度体检 → 指标**：同地区比较和逐月趋势。

## Relate 的使用方式
模式：**单个文件**（`graph/mealsafe.rl`），网页端另以**内存**模式运行同一图模型做展示。

- 选择此模式的原因：
  - 单个 `.rl` 文件可以随仓库提交、复制和审阅，任何人克隆仓库后不连数据库就能用 CLI 或 MCP 只读查询全省关系图（`--read-only`），适合课题组共享和 AI 智能体离线使用。
  - 网站部署在无本地磁盘的边缘环境，无法写文件，所以浏览器里用 Relate 的 WebAssembly 包在模块 worker 中开一个内存库：每次打开「关系图」页面时，服务器返回已算好的关系，载入内存后用 Cypher 查询并绘图，关闭即释放，不留任何数据在浏览器。
  - 不选目录模式：目录模式带 WAL 和多个文件，适合持续写入；我们的图是从汇总表定期重建的只读快照，单文件更简单。
- 图模型的内容（只放月度汇总，不含原始记录和个人信息）：
  ```text
  (:Canteen {id, label})-[:IN_CITY]->(:City)
  (:Canteen)-[:HAS_CHECKUP]->(:Checkup {label: 月份, light, value: 风险分})      // 网页内存图
  (:Checkup)-[:MEASURES {value}]->(:Metric {label, light, value})               // 网页内存图
  (:Metric)-[:FROM_TABLE]->(:Dataset {label, note: "浙江省公共数据开放平台"})
  (:Canteen)-[:BUYS_FROM {value: 份额}]->(:Supplier)
  (:Canteen)-[:HAS_DATA {value: "月份:记录数"}]->(:Dataset)                     // 仓库单文件图
  (:Rule {label: 钱菜一致|支出与供餐一致|批次不断链})-[:USES]->(:Dataset)
  ```
  灯号在读取时由 `src/lib/scoring.ts` 计算，图只保存结果，不重新计算任何数字。

## 设置和运行
先决条件：Bun 1.x、可访问项目数据库的 `PG*` 环境变量（仅导出图时需要）、Relate CLI。

```sh
# 1. 安装 Relate CLI（脚本会校验签名和 SHA-256，只把二进制装到 ~/.local/bin）
curl -sSfL https://relatedb.ai/install.sh -o /tmp/relate-install.sh && bash /tmp/relate-install.sh && rm /tmp/relate-install.sh
export PATH="$HOME/.local/bin:$PATH"   # 若提示 relate: command not found
relate --version                         # Relate v1.6.0

# 2. 安装依赖并启动网站（浏览器端引擎已放在 public/relate/）
bun install
bun run dev                              # 打开 /graph 查看关系图

# 3. 从数据库重建单文件图（写 graph/mealsafe.cypher 与 graph/mealsafe.rl，并核对节点/关系数）
bun scripts/export-graph.ts

# 4. 只读查询，得到第一批结果
relate --database graph/mealsafe.rl --read-only --mode envelope \
  -c "MATCH (m:Metric)-[:FROM_TABLE]->(d:Dataset) RETURN d.label AS dataset, count(m) AS metrics ORDER BY metrics DESC LIMIT 10"
relate --database graph/mealsafe.rl --read-only --mode envelope \
  -c "MATCH (c:Canteen)-[:HAS_DATA]->(d:Dataset) RETURN d.label AS dataset, count(c) AS canteens ORDER BY canteens DESC LIMIT 10"

# 5. 给本地 AI 智能体用（MCP，只读）
relate serve --mcp stdio --database graph/mealsafe.rl --read-only
```

## 数据存储位置
- `graph/mealsafe.rl` — Relate 单文件图库（持久化，可提交）。
- `graph/mealsafe.cypher` — 同一张图的 Cypher 种子脚本，可人工审阅 diff，也可重新导入。
- `scripts/export-graph.ts` — 重建上述两个文件的脚本。
- `public/relate/` — 浏览器用的 Relate WebAssembly 引擎；`public/relate-worker.js` 运行内存库。
- 原始记录与月度汇总在 Lovable Cloud 数据库（`rec_*`、`monthly_metrics`），不在仓库中。

数据来源：浙江省公共数据开放平台。
