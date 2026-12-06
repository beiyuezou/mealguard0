import { describe, expect, it } from "vitest";
import { decryptText, encryptText, mask } from "@/lib/crypto.server";

process.env["DATA_ENC_KEY"] = "test-key-for-unit-tests-only";

describe("敏感字段加密", () => {
  it("密文不含原文，且能解回原文", async () => {
    const c = await encryptText("某某付款账户");
    expect(c).not.toContain("某某");
    expect(await decryptText(c)).toBe("某某付款账户");
  });
  it("页面只显示脱敏结果", () => {
    expect(mask("13800001111")).toBe("1******1");
  });
});
