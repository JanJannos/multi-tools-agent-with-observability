import { toolsCfg, str, num } from "../framework/globalConfig";
import { TOOL_REQUEST_TIMEOUT_MS } from "../llm/constants";
import { type ToolDefinition, readCacheTtl } from "./BaseTool";

const wsCfg = (toolsCfg.webSearch as Record<string, unknown>) ?? {};
const SEARXNG_URL = process.env.SEARXNG_URL ?? str(wsCfg, "baseUrl", "http://localhost:8080");
const RESULT_LIMIT = num(wsCfg, "resultLimit", 3);
const MAX_CHARS = num(wsCfg, "maxChars", 2000);

export const webSearchTool: ToolDefinition = {
  name: "web_search",
  description: "Search the web for up-to-date information.",
  parameters: '{ "query": "string — search query" }',
  cacheTtlSec: readCacheTtl("webSearch", 300),
  execute: async ({ query }) => {
    const q = encodeURIComponent(String(query));
    const res = await fetch(`${SEARXNG_URL}/search?q=${q}&format=json&language=en`, {
      signal: AbortSignal.timeout(TOOL_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Web search failed: ${res.status}`);
    const data = (await res.json()) as { results?: Array<{ title: string; content?: string; url: string }> };
    const results = (data.results ?? []).slice(0, RESULT_LIMIT);
    if (results.length === 0) return "No results found.";
    return results.map((r) => `${r.title}\n${r.content ?? ""}`).join("\n\n").slice(0, MAX_CHARS);
  },
};
