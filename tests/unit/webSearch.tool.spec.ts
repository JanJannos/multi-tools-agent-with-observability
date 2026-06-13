import { afterEach, describe, expect, it, vi } from "vitest";
import { webSearchTool } from "@observability-agent/core";

const mockFetch = (response: { ok: boolean; status?: number; json?: () => Promise<unknown> }) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    status: response.ok ? 200 : (response.status ?? 500),
    ...response,
  }));
};

afterEach(() => vi.unstubAllGlobals());

describe("webSearchTool — SearXNG", () => {
  it("returns top 3 results from SearXNG JSON response", async () => {
    mockFetch({
      ok: true,
      json: async () => ({
        results: [
          { title: "LangGraph Overview", content: "LangGraph is a framework for agentic workflows.", url: "https://example.com/1" },
          { title: "LangGraph Docs", content: "Build stateful agents with LangGraph.", url: "https://example.com/2" },
          { title: "LangGraph GitHub", content: "Open source library by LangChain.", url: "https://example.com/3" },
          { title: "Fourth result", content: "Should be ignored.", url: "https://example.com/4" },
        ],
      }),
    });

    const result = await webSearchTool.execute({ query: "What is LangGraph?" });
    expect(result).toContain("LangGraph is a framework");
    expect(result).toContain("Build stateful agents");
    expect(result).toContain("Open source library");
    expect(result).not.toContain("Should be ignored");
  });

  it("returns no results message when SearXNG returns empty results", async () => {
    mockFetch({
      ok: true,
      json: async () => ({ results: [] }),
    });

    const result = await webSearchTool.execute({ query: "xyzzy123notaquery" });
    expect(result).toBe("No results found.");
  });

  it("throws when SearXNG returns non-ok response", async () => {
    mockFetch({ ok: false, status: 500 });

    await expect(webSearchTool.execute({ query: "test" })).rejects.toThrow("Web search failed: 500");
  });
});
