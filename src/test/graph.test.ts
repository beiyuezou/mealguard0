import { describe, expect, it } from "vitest";
import { buildCanteenGraph, graphStatements } from "@/lib/graph";

const input = {
  canteen: { license: "JY1", name: "甲食堂", region: "金华市" }, month: "2022-03-01", light: "red" as const, score: 40,
  metrics: [
    { key: "retention_coverage", label: "留样覆盖率", table: "留样表", value: "80%", light: "red" as const },
    { key: "retention_ok_rate", label: "留样时长达标率", table: "留样表", value: "90%", light: "green" as const },
  ],
  supplier: { name: "某供应商", share: "60%" },
  peers: [{ license: "JY1", name: "甲食堂" }, { license: "JY2", name: "乙食堂" }],
  rules: [{ key: "money", title: "钱菜一致", tables: ["资金流水"], status: "gray" as const }],
};

describe("buildCanteenGraph", () => {
  it("两个指标共用一张数据表时只建一个数据表节点", () => {
    const g = buildCanteenGraph(input);
    expect(g.nodes.filter((n) => n.kind === "Dataset" && n.label === "留样表")).toHaveLength(1);
    expect(g.edges.filter((e) => e.type === "FROM_TABLE")).toHaveLength(2);
  });
  it("共用供应商的其他食堂连到同一供应商，本食堂不重复", () => {
    const g = buildCanteenGraph(input);
    const buys = g.edges.filter((e) => e.type === "BUYS_FROM");
    expect(buys.map((e) => e.from).sort()).toEqual(["canteen:JY1", "canteen:JY2"]);
  });
  it("生成的语句把取值放在参数里", () => {
    const st = graphStatements(buildCanteenGraph(input));
    expect(st.every((s) => !s.cypher.includes("甲食堂"))).toBe(true);
  });
});
