import { describe, expect, it } from "vitest";
import { inferTable, parseDateTime, regionFrom, isDeletedStatus } from "@/lib/schema";

describe("真实数据字段", () => {
  it("行政区划代码换成地市", () => {
    expect(regionFrom("330702")).toBe("金华市");
    expect(regionFrom("330902")).toBe("舟山市");
  });
  it("按平台表头识别表类型", () => {
    expect(inferTable(["主键ID", "留样时间", "销样时间", "食堂食品经营许可证编号"])).toBe("retention");
    expect(inferTable(["消毒起始时间", "消毒结束时间"])).toBe("disinfection");
    expect(inferTable(["配送单号", "送达日期", "食材名称"])).toBe("invoice");
    expect(inferTable(["浙食链应用信息ID", "食品名称", "食品质量数量"])).toBe("trace");
  });
  it("时间格式", () => {
    expect(parseDateTime("2026/3/5 11:30")).toBe("2026-03-05T11:30:00+08:00");
    expect(parseDateTime("20260305")).toBe("2026-03-05T00:00:00+08:00");
  });
  it("删除状态的行不导入", () => {
    expect(isDeletedStatus("已删除")).toBe(true);
    expect(isDeletedStatus("1")).toBe(false);
  });
});

describe("金华/嘉兴真实文件", () => {
  it("接受 18 位信用代码作为食堂编号", async () => {
    const { LICENSE_RE, isBlank, cityFromFileName } = await import("@/lib/schema");
    expect(LICENSE_RE.test("12330000470028737Y")).toBe(true);
    expect(LICENSE_RE.test("JY33306210198289")).toBe(true);
    expect(LICENSE_RE.test("空")).toBe(false);
    expect(isBlank("空")).toBe(true);
    expect(cityFromFileName("金华_省回流_监督抽检.csv")).toBe("金华市");
    expect(parseDateTime("2023-02-15 00:00:00.0")).toBe("2023-02-15T00:00:00+08:00");
  });
});
