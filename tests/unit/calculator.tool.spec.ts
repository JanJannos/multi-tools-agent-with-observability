import { afterEach, describe, expect, it, vi } from "vitest";
import { createCalculatorTool } from "@observability-agent/core";

describe("createCalculatorTool", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("POSTs the normalized expression to api.mathjs.org", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: "700", error: null }),
      }),
    );

    const tool = createCalculatorTool("https://api.mathjs.org/v4/");
    const result = await tool.execute({ expression: "(89 + 11) * 7" });

    expect(result).toBe("700");
    expect(fetch).toHaveBeenCalledWith(
      "https://api.mathjs.org/v4/",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expr: "(89 + 11) * 7" }),
      }),
    );
  });

  it("converts ^ to pow() before calling the API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: "1024", error: null }),
      }),
    );

    const tool = createCalculatorTool("https://api.mathjs.org/v4/");
    await tool.execute({ expression: "2^10" });

    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: JSON.stringify({ expr: "pow(2, 10)" }),
      }),
    );
  });

  it("rejects invalid expressions before calling the API", async () => {
    const tool = createCalculatorTool();
    await expect(tool.execute({ expression: "undefined" })).rejects.toThrow("Invalid calculator expression");
  });

  it("surfaces API errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: null, error: "Undefined symbol foo" }),
      }),
    );

    const tool = createCalculatorTool("https://api.mathjs.org/v4/");
    await expect(tool.execute({ expression: "foo" })).rejects.toThrow("Undefined symbol foo");
  });
});
