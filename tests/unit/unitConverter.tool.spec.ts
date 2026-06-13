import { afterEach, describe, expect, it, vi } from "vitest";
import { createUnitConverterTool, normalizeUnit } from "@observability-agent/core";

describe("normalizeUnit", () => {
  it("maps aliases to UnitFYI slugs", () => {
    expect(normalizeUnit("miles")).toBe("mile");
    expect(normalizeUnit("F")).toBe("fahrenheit");
    expect(normalizeUnit("gallons")).toBe("gallon-us");
  });
});

describe("createUnitConverterTool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls UnitFYI and formats the answer", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: "160.9344" }),
      }),
    );

    const tool = createUnitConverterTool("https://unitfyi.test/api/convert/");
    const result = await tool.execute({ value: 100, from: "miles", to: "km" });

    expect(result).toBe("100 miles = 160.9344 km");
    expect(fetch).toHaveBeenCalledWith(
      "https://unitfyi.test/api/convert/?from=mile&to=kilometer&value=100",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("surfaces API errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ error: "Unknown unit: foo" }),
      }),
    );

    const tool = createUnitConverterTool();
    await expect(tool.execute({ value: 1, from: "foo", to: "bar" })).rejects.toThrow(
      "Unknown unit: foo",
    );
  });
});
