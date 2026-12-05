import { describe, expect, it } from "vitest";
import { coveredMetrics, type MetricRow, DEFAULT_THRESHOLDS as T, METRICS, judgeMetric, quantile, riskScore, isDeclining } from "@/lib/scoring";

const cov = METRICS.find((m) => m.key === "retention_coverage")!;
const okRate = METRICS.find((m) => m.key === "retention_ok_rate")!;

describe("体检口径", () => {
  it("风险分 = 红灯×20 + 黄灯×8，封顶 100", () => {
    expect(riskScore(["red", "yellow", "yellow", "green"], T)).toBe(36);
    expect(riskScore(["red", "red", "red", "red", "red", "red"], T)).toBe(100);
  });
  it("覆盖率低于 50% 为红灯", () => {
    expect(judgeMetric(cov, 0.49, [0.9, 0.95, 0.96, 0.97], [], T).light).toBe("red");
  });
  it("连续 2 个月下降为红灯", () => {
    expect(judgeMetric(okRate, 0.7, [0.6, 0.65, 0.7, 0.9], [0.9, 0.8], T).light).toBe("red");
    expect(isDeclining([0.9, 0.95, 0.7], 2, 0.03)).toBe(false);
  });
  it("低于同地区下四分位为黄灯", () => {
    const region = [0.8, 0.9, 0.92, 0.95, 0.97];
    const cut = quantile(region, 0.25)!;
    expect(cut).toBeCloseTo(0.9);
    expect(judgeMetric(cov, 0.85, region, [], T).light).toBe("yellow");
    expect(judgeMetric(cov, 0.93, region, [], T).light).toBe("green");
  });
  it("未见记录不判灯", () => {
    expect(judgeMetric(cov, null, [0.9], [], T).light).toBe("gray");
  });
  it("该地区没有接入的表不判红灯（未接入≠未执行）", () => {
    const row = { retention_records: 20, disinfection_records: 0, invoice_records: 0, trace_records: 0, alert_count: 0 } as unknown as MetricRow;
    const c = coveredMetrics([row]);
    expect(c.has("retention_coverage")).toBe(true);
    expect(c.has("disinfection_rate")).toBe(false);
    expect(c.has("invoice_coverage")).toBe(false);
  });
});
