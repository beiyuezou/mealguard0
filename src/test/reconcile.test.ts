import { describe, expect, it } from "vitest";
import { DEFAULT_RECON, batchTraceRate, moneyGapRate, reconcileRules } from "@/lib/scoring";

const all = { money: true, spend: true, batch: true };

describe("三条对账规则", () => {
  it("差值率 = 差额 ÷ 票据金额，超过 3% 标记", () => {
    expect(moneyGapRate({ invoice_amount: 1000, gap_amount: 30 })).toBeCloseTo(0.03);
    const [money] = reconcileRules({ invoice_amount: 1000, paid_amount: 960, gap_amount: 40 }, [], DEFAULT_RECON, all);
    expect(money?.status).toBe("flag");
    const [ok] = reconcileRules({ invoice_amount: 1000, paid_amount: 980, gap_amount: 20 }, [], DEFAULT_RECON, all);
    expect(ok?.status).toBe("ok");
  });
  it("数据未接入时一律灰色，不给数字", () => {
    const r = reconcileRules({ invoice_amount: 1000, gap_amount: 500 }, [], DEFAULT_RECON, { money: false, spend: false, batch: false });
    expect(r.every((x) => x.status === "gray" && x.value == null)).toBe(true);
  });
  it("人均餐费跳出自身近 12 个月四分位才标记，历史不足 4 个月不判定", () => {
    const hist = [10, 10.2, 9.8, 10.1, 10, 9.9].map((p) => ({ meal_spend: p * 100, diners: 100 }));
    const spend = (p: number, h = hist) => reconcileRules({ meal_spend: p * 100, diners: 100 }, h, DEFAULT_RECON, all)[1];
    expect(spend(14)?.status).toBe("flag");
    expect(spend(10)?.status).toBe("ok");
    expect(spend(14, hist.slice(0, 3))?.status).toBe("ok");
  });
  it("批次：匹配不到 = 断链，匹配多条 = 重复", () => {
    expect(batchTraceRate({ filings: 10, filings_matched: 7, filings_dup: 1 })).toEqual({ rate: 0.7, broken: 2, dup: 1 });
    expect(reconcileRules({ filings: 5, filings_matched: 5, filings_dup: 0 }, [], DEFAULT_RECON, all)[2]?.status).toBe("ok");
  });
});
