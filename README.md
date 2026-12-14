# MealGuard
> A digital health inspector for school canteens: MealGuard turns multi-source school canteen records from the Zhejiang Public Data Open Platform into a multi-dimensional monthly "digital checkup" for parents, regulators and schools. It uses the **Relate embedded graph database** to uncover hidden supply-chain and metric relationships, and a tightly constrained, explainable AI to provide objective interpretation of findings and nutrition advice.
<img width="2032" height="1132" alt="image" src="https://github.com/user-attachments/assets/b771b0aa-c493-4fa1-95bc-280e36a3e54b" />

---
<img width="2298" height="1254" alt="image" src="https://github.com/user-attachments/assets/e4a92b1f-2373-43f9-98ea-16ea103c12bb" />


## Use Cases

Data on food sample retention, tableware disinfection, kitchen temperature and humidity alerts, ingredient invoices and certificates, and purchase traceability for primary and secondary school canteens in Zhejiang is usually scattered across a dozen or more separate public datasets. Looking at any single record stream makes it hard to see the full picture, and each stakeholder has different needs:

- **Parents**: need to understand complex inspection terminology, know what their child will eat next week, whether meals are nutritionally balanced, and whether there are allergy risks.
- **Regulators**: need to quickly pinpoint problematic canteens with limited staff, and identify potential "linked risks" and gaps in financial records.
- **Schools and canteens**: need to standardize menu planning and get genuine feedback and satisfaction ratings from students.
<img width="2244" height="1224" alt="image" src="https://github.com/user-attachments/assets/56d017f6-3dab-40aa-8574-434170381534" />


### Critical Relationship Networks

In MealGuard, flat tables alone cannot answer the core risk questions. The following graph relationships are essential:

1. **Canteen → Supplier ← Other Canteens (`BUYS_FROM`)**  
   Many schools share the same bulk ingredient suppliers. When a quality alert is raised for an ingredient batch or a supplier, the graph instantly reaches every connected school, enabling "one alert, network-wide check."
2. **Metric → Dataset (`FROM_TABLE`)**  
   Makes clear which raw dataset each red/yellow checkup light is calculated from, and distinguishes "data not connected" (gray) from "requirement not met" (red) to avoid misjudgment.
3. **Reconciliation Rule → Dataset (`USES`)**  
   Reconciliation models such as money-to-food consistency, spending-to-meals-served matching, and unbroken batch chains rely on closed-loop checks across multiple datasets, and only light up once all required data is connected.
4. **Canteen → Monthly Checkup → Specific Metrics (`IN_CITY` / `HAS_CHECKUP` / `MEASURES`)**  
   Builds a cross-region, cross-month history graph to analyze seasonal metric fluctuations and remediation trends.

<img width="2292" height="1218" alt="image" src="https://github.com/user-attachments/assets/4cc1d509-dc94-42a3-be17-e57d50dcea54" />

---

## How Relate Is Used

**Operating mode**: **Single file (`graph/mealsafe.rl`)** combined with **in-browser memory mode (WebAssembly In-Memory)**.

### Why This Mode

- **Single-file mode (offline, portable, easy to share for review)**:  
  The entire graph is stored in one `.rl` file and versioned directly in the Git repository. Any researcher or reviewer who clones the project can run full read-only Cypher queries through the Relate CLI or MCP **without configuring any database server**, which is ideal for offline AI agent analysis and sharing within research teams.
- **In-browser memory mode (fits stateless edge runtimes)**:  
  MealGuard is deployed on edge runtimes such as Cloudflare Workers, which have no local disk and cannot read or write local files. The frontend uses `@relate/relate-wasm` to spin up a lightweight, purely in-memory Relate instance inside a Web Worker. When a user opens the graph page, the server returns pre-aggregated graph data that is loaded into memory, Cypher queries run in real time, and the topology is rendered. Everything is discarded when the page closes, giving fast responses with no local data left behind for privacy.
- **Why not directory mode**:  
  Directory mode is mainly designed for high-frequency concurrent writes with a write-ahead log (WAL). MealGuard's graph is rebuilt offline on a regular schedule from manually reviewed monthly data snapshots, so a read-only single-file snapshot is simpler, lighter and fully traceable.
<img width="2194" height="1208" alt="image" src="https://github.com/user-attachments/assets/5f3888dd-ec36-4e76-b990-40fe6db82c3a" />


### Graph Schema

The graph model strictly follows the principle of storing only monthly aggregates and relationship facts, with no student or personal sensitive information:

```text
(:Canteen {id, label})-[:IN_CITY]->(:City {name})
(:Canteen)-[:HAS_CHECKUP]->(:Checkup {label: month, light, value: risk score})
(:Checkup)-[:MEASURES {value}]->(:Metric {label, light, value})
(:Metric)-[:FROM_TABLE]->(:Dataset {label, note: "Zhejiang Public Data Open Platform"})
(:Canteen)-[:BUYS_FROM {value: purchase share}]->(:Supplier {name})
(:Canteen)-[:HAS_DATA {value: "month:record count"}]->(:Dataset)
(:Rule {label: "Money-Food Consistency"|"Spending-Meals Consistency"|"Unbroken Batch Chain"})-[:USES]->(:Dataset)
```

> **Calculation boundary**: All red/yellow/green risk lights and weighted risk scores are calculated strictly by pure functions (`src/lib/scoring.ts`). Relate only stores and displays structured relationships and never invents calculated values.
<img width="2252" height="1218" alt="image" src="https://github.com/user-attachments/assets/3f068933-4ed4-4e33-9429-b1392bc90354" />

---
<img width="2616" height="1534" alt="image" src="https://github.com/user-attachments/assets/3e35d70d-c934-4190-98ef-2dfe36b617ef" />

## Core Features

| Module | Route | Purpose and Capabilities |
| :--- | :--- | :--- |
| **Parent Dashboard** | `/board/parent` | Simple red/yellow/green traffic lights. Click through to see the exact deduction formula and the regulation behind it, closing the expertise gap. |
| **Regulator Dashboard** | `/board/regulator` | Calculates a weighted risk score as "red lights × 20 + yellow lights × 8" to produce a targeted inspection list, with three built-in financial reconciliation checks. |
| **Student Menu & Nutrition** | `/board/student` | AI-structured parsing of weekly menus, food pyramid proportions and nutrition radar, alerts for repeated fried or processed meat dishes, family dinner suggestions to balance the day (Dinner Balance), and anonymous student food safety feedback. |
| **Embedded Graph Explorer** | `/graph` | Multi-column relationship graph powered by Relate WASM, with 4 built-in Cypher exploration queries to trace cross-school supply chains in one click. |
| **Safe, Explainable AI** | `/chat` | Supports Chinese and English, connected to read-only graph tools, and strictly limited to explaining objective facts calculated by the system, with source citations. |
| **Review Workbench** | `/review` & `/data` | Follows the principle "a risk is a lead, not a penalty." Sensitive fields in newly imported datasets are encrypted with AES-256-GCM, and data only affects the main dashboards after a reviewer approves it. |

---
<img width="2618" height="1538" alt="image" src="https://github.com/user-attachments/assets/a2873d3b-b6c6-4863-905a-04ad9a7c65a3" />

## Setup and Running

### Prerequisites
- **Runtime**: Bun 1.x / Node 20+
- **Relate CLI**: v1.6.0+ (for exploring the local single-file database and MCP access)

### 1. Install the Relate CLI
```sh
# Download and run the Relate binary install script
curl -sSfL https://relatedb.ai/install.sh -o /tmp/relate-install.sh && bash /tmp/relate-install.sh && rm /tmp/relate-install.sh
export PATH="$HOME/.local/bin:$PATH"
relate --version
```

### 2. Start the Local Development Environment
```sh
bun install
bun run dev
# Visit http://localhost:8080 to try all dashboards and the in-memory graph at /graph
```

### 3. Explore the Single-File Graph Read-Only with the Relate CLI
```sh
# Count the checkup metrics linked to each public dataset
relate --database graph/mealsafe.rl --read-only --mode envelope \
  -c "MATCH (m:Metric)-[:FROM_TABLE]->(d:Dataset) RETURN d.label AS dataset, count(m) AS linked_metrics ORDER BY linked_metrics DESC LIMIT 10"

# Find the data sources connected to the most canteens
relate --database graph/mealsafe.rl --read-only --mode envelope \
  -c "MATCH (c:Canteen)-[:HAS_DATA]->(d:Dataset) RETURN d.label AS dataset, count(c) AS canteen_coverage ORDER BY canteen_coverage DESC LIMIT 10"
```

### 4. Connect a Local AI Agent (MCP)
With the Model Context Protocol, you can mount the local read-only graph database as an external knowledge source in Claude Desktop or other AI agent tools:
```sh
relate serve --mcp stdio --database graph/mealsafe.rl --read-only
```

### 5. Run the Quality and Compliance Test Suite
```sh
bunx vitest run
# Runs the full unit test suite for scoring functions, graph building, nutrition radar, encryption and masking, and reconciliation checks
```

---
<img width="1742" height="1512" alt="image" src="https://github.com/user-attachments/assets/5812c4f6-527c-4caa-b4fe-41921d33c5ab" />

## Data Storage and Assets

- `graph/mealsafe.rl`: The persistent single-file graph database compiled by Relate (committed to the Git repository).
- `graph/mealsafe.cypher`: Cypher seed script for rebuilding the graph, readable for manual verification and version diff review.
- `scripts/export-graph.ts`: End-to-end script that extracts data from the business summary tables and regenerates the `.cypher` and `.rl` files.
- `public/relate/`: Static Relate WebAssembly engine bundle loaded and run in the browser.
- `src/lib/graph.ts`: Pure-function graph builder and mapping of parameterized Cypher queries.

---

## Data Sources and Compliance

- All public school canteen data in this project comes from the **Zhejiang Public Data Open Platform**.
- Sensitive transaction fields (including payer accounts, payment document numbers and remediation contact phone numbers) are stored encrypted with AES-256-GCM, balancing public transparency with privacy compliance.

demo url:https://mealguard0.lovable.app

demo video:https://youtu.be/VxeLjWXt0Jo
