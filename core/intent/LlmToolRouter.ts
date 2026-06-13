import { createHash } from "node:crypto";
import type Redis from "ioredis";
import {
  OLLAMA_REPLY_NUM_CTX,
  OLLAMA_REPLY_NUM_PREDICT,
  OLLAMA_ROUTE_NUM_CTX,
  OLLAMA_ROUTE_NUM_PREDICT,
} from "../llm/constants";
import type { ILlmClient, LlmMessage } from "../llm/types";
import type { ToolDefinition } from "../tools/BaseTool";
import { normalizeUnit } from "../tools/unitConverter.tool";
import type {
  ConversationHistory,
  IntentRoute,
  LlmAgentResult,
} from "./types";

const ROUTE_CACHE_TTL_SEC = 3600;

const ROUTING_TOOL_LINE: Record<string, string> = {
  calculator: "calculator args.expression",
  weather: "weather args.city",
  web_search: "web_search args.query",
  unit_converter: "unit_converter args.value,from,to",
  database_query:
    "database_query args.sql tables product_catalog_items(id,name,category,price,stock) product_order_records(id,product_id,quantity,status,created_at)",
};

const routeCacheFingerprint = (tools: ToolDefinition[]): string =>
  createHash("sha256").update(buildToolRoutingPrompt(tools)).digest("hex").slice(0, 16);

export const buildRouteCacheKey = (
  task: string,
  tools: ToolDefinition[],
  history?: ConversationHistory | null,
): string => {
  const historyKey =
    history
      ?.map(
        (turn) =>
          `${turn.prompt}:${turn.answer ?? ""}:${turn.trace.map((s) => `${s.toolName}:${JSON.stringify(s.toolArgs)}`).join("|")}`,
      )
      .join("\n") ?? "";
  const taskHash = createHash("sha256").update(`${task}\n${historyKey}`).digest("hex");
  return `route:${routeCacheFingerprint(tools)}:${taskHash}`;
};

export const cacheToolRoute = async (
  redis: Redis,
  task: string,
  tools: ToolDefinition[],
  history: ConversationHistory | null | undefined,
  route: IntentRoute,
  model: string,
): Promise<void> => {
  const cacheKey = buildRouteCacheKey(task, tools, history);
  await redis.set(cacheKey, JSON.stringify({ route, model }), "EX", ROUTE_CACHE_TTL_SEC);
};

const normalizeRouteArgs = (route: IntentRoute): IntentRoute => {
  if (route.toolName === "unit_converter") {
    const { value, from, to } = route.toolArgs;
    return {
      ...route,
      toolArgs: {
        value,
        from: normalizeUnit(String(from ?? "")),
        to: normalizeUnit(String(to ?? "")),
      },
    };
  }
  return route;
};

const toolCatalogLine = (tools: ToolDefinition[]): string =>
  tools
    .map((tool) => ROUTING_TOOL_LINE[tool.name] ?? `${tool.name}(${tool.parameters})`)
    .join("; ");

export const buildToolRoutingPrompt = (tools: ToolDefinition[]): string => {
  const catalog = toolCatalogLine(tools);
  return [
    'Output ONLY {"fn":"<name>","input":{...}} JSON. Pick one fn from the list.',
    "fn is the bare name. input matches that fn's parameters.",
    "calculator: math expressions with numbers and operators only(+,-,*,/,^,%). unit_converter: any unit or temperature conversion. weather: city weather ONLY. web_search: who/what/where/why/how questions,facts,geography,history,people,science,news. database_query: product/order SQL,price filter,stock,category,joins.",
    `Fns: ${catalog}.`,
  ].join(" ");
};

export const buildFollowUpRoutingPrompt = (tools: ToolDefinition[]): string => {
  const catalog = toolCatalogLine(tools);
  return [
    'Output ONLY json: {"fn":"<name>","input":{...}}. No other keys. No plain text.',
    "Replace ALL history references with actual values BEFORE writing input: 'the result'/'it'/'that number' → use the actual value from prior turns.",
    'calculator input.expression must contain ONLY numbers and operators (+,-,*,/,^,%). NEVER compute math yourself.',
    'unit_converter: use actual number from history. weather: use actual city. web_search: any explanation/fact/why question. database_query: any SQL query.',
    `Fns: ${catalog}.`,
  ].join(" ");
};


export const formatToolCatalog = (
  tools: ToolDefinition[],
): Array<{ name: string; description: string; parameters: string }> =>
  tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));

export const buildSynthesisMessages = (task: string, toolOutput: string): LlmMessage[] => [
  {
    role: "system",
    content:
      "You are a helpful assistant. A tool was called to answer the user's question. " +
      "Use only the Observation below to write a clear, concise answer. " +
      "Never say you cannot help. Never reveal raw JSON — summarise numbers, facts, or data in plain language.",
  },
  {
    role: "user",
    content: `Question: ${task}\nObservation: ${toolOutput}\nAnswer:`,
  },
];

export const buildLlmRoutingMessages = (
  task: string,
  tools: ToolDefinition[],
  history?: ConversationHistory | null,
): LlmMessage[] => {
  if (history?.length) {
    const context = history
      .map((turn, i) => `[Turn ${i + 1}] Q: ${turn.prompt} → A: ${turn.answer ?? "?"}`)
      .join("\n");
    return [
      { role: "system", content: buildFollowUpRoutingPrompt(tools) },
      { role: "user", content: `Prior turns:\n${context}\n\nTask: ${task}` },
    ];
  }

  return [{ role: "user", content: `${buildToolRoutingPrompt(tools)}\n\nTask: ${task}` }];
};

const TOOL_SCALAR_ARG_KEY: Record<string, string> = {
  calculator: "expression",
  weather: "city",
  web_search: "query",
  database_query: "sql",
};

const toolArgsFromScalar = (toolName: string, value: unknown): Record<string, unknown> | null => {
  const key = TOOL_SCALAR_ARG_KEY[toolName];
  if (!key || value === null || value === undefined) return null;
  return { [key]: value };
};

const repairTruncatedJson = (jsonText: string): string => {
  let repaired = jsonText.trim();
  if (!repaired.startsWith("{")) return repaired;
  const quotes = (repaired.match(/(?<!\\)"/g) ?? []).length;
  if (quotes % 2 !== 0) repaired += '"';
  const opens = (repaired.match(/\{/g) ?? []).length;
  const closes = (repaired.match(/\}/g) ?? []).length;
  if (opens > closes) repaired += "}".repeat(opens - closes);
  return repaired;
};

const TOOL_NAME_ALIASES: Record<string, string> = {
  wiki: "web_search",
  wikipedia: "web_search",
  search: "web_search",
  google: "web_search",
  bing: "web_search",
  duckduckgo: "web_search",
  ddg: "web_search",
  langgraph: "web_search",
  wolfram: "calculator",
};

const resolveToolName = (raw: unknown, allowedTools: ReadonlySet<string>): string | null => {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (allowedTools.has(trimmed)) return trimmed;
  const base = trimmed.replace(/\(.*$/, "").trim();
  if (allowedTools.has(base)) return base;
  const alias = TOOL_NAME_ALIASES[base.toLowerCase()];
  return alias && allowedTools.has(alias) ? alias : null;
};


const parseJsonToolRoute = (
  jsonText: string,
  allowedTools: ReadonlySet<string>,
): IntentRoute | null => {
  try {
    const parsed = JSON.parse(repairTruncatedJson(jsonText)) as Record<string, unknown>;
    const tool = resolveToolName(parsed.fn ?? parsed.tool, allowedTools);
    const args = parsed.input ?? parsed.args ?? parsed.arguments;
    if (tool) {
      if (args && typeof args === "object") {
        return normalizeRouteArgs({ toolName: tool, toolArgs: args as Record<string, unknown> });
      }
      const scalarArgs = toolArgsFromScalar(tool, args);
      if (scalarArgs) return { toolName: tool, toolArgs: scalarArgs };
    }

    const toolKeys = Object.keys(parsed).filter((key) => allowedTools.has(key));
    if (toolKeys.length === 1) {
      const toolName = toolKeys[0];
      const toolArgs = parsed[toolName];
      if (toolArgs && typeof toolArgs === "object") {
        return normalizeRouteArgs({ toolName, toolArgs: toolArgs as Record<string, unknown> });
      }
      const scalarArgs = toolArgsFromScalar(toolName, toolArgs);
      if (scalarArgs) return { toolName, toolArgs: scalarArgs };
    }

    for (const [toolName, argKey] of Object.entries(TOOL_SCALAR_ARG_KEY)) {
      if (!allowedTools.has(toolName)) continue;
      const value = parsed[argKey];
      if (value === null || value === undefined || value === "") continue;
      const argKeys = Object.keys(parsed).filter(
        (key) => key !== "tool" && key !== "args" && key !== "arguments" && parsed[key] != null,
      );
      if (argKeys.length === 1 && argKeys[0] === argKey) {
        const scalarArgs = toolArgsFromScalar(toolName, value);
        if (scalarArgs) return normalizeRouteArgs({ toolName, toolArgs: scalarArgs });
      }
    }
  } catch {
    return null;
  }

  return null;
};

const parseToolColonRoute = (
  content: string,
  allowedTools: ReadonlySet<string>,
): IntentRoute | null => {
  for (const toolName of allowedTools) {
    const match = content.match(new RegExp(`${toolName}\\s*:\\s*"(.*?)"`, "i"));
    if (!match) continue;
    const scalarArgs = toolArgsFromScalar(toolName, match[1]);
    if (scalarArgs) return { toolName, toolArgs: scalarArgs };
  }
  return null;
};

const parseSqlBlockRoute = (
  content: string,
  allowedTools: ReadonlySet<string>,
): IntentRoute | null => {
  if (!allowedTools.has("database_query")) return null;

  const fenced = content.match(/```(?:sql)?\s*(SELECT[\s\S]*?);?\s*```/i);
  if (fenced) {
    return { toolName: "database_query", toolArgs: { sql: fenced[1].trim() } };
  }

  const bare = content.match(/^\s*(SELECT[\s\S]+)$/i);
  if (bare) {
    return { toolName: "database_query", toolArgs: { sql: bare[1].replace(/;+\s*$/, "").trim() } };
  }

  return null;
};

const parseFunctionStyleToolRoute = (
  content: string,
  allowedTools: ReadonlySet<string>,
): IntentRoute | null => {
  const fnMatch = content.match(/(\w+)\s*\(\s*(\{[\s\S]*\})\s*\)/);
  if (!fnMatch) return null;

  const toolName = fnMatch[1];
  if (!allowedTools.has(toolName)) return null;

  try {
    const args = JSON.parse(fnMatch[2]) as Record<string, unknown>;
    if (!args || typeof args !== "object") return null;
    return normalizeRouteArgs({ toolName, toolArgs: args });
  } catch {
    return null;
  }
};

export const parseAgentResponse = (
  content: string,
  allowedTools: ReadonlySet<string>,
): LlmAgentResult | null => {
  const stripped = content
    .replace(/```json\s*/gi, "")
    .replace(/```/g, "")
    .replace(/\s*=>\s*[\s\S]*$/, "")
    .trim();

  const jsonMatch = stripped.match(/\{[\s\S]*\}/)?.[0] ?? (stripped.startsWith("{") ? stripped : null);
  if (jsonMatch) {
    const route = parseJsonToolRoute(jsonMatch, allowedTools);
    if (route) {
      return {
        kind: "tool",
        route,
        model: "",
        promptTokens: 0,
        completionTokens: 0,
        llmRaw: content.trim(),
        routeDurationMs: 0,
        source: "llm",
      };
    }
  }

  const colonRoute = parseToolColonRoute(stripped, allowedTools);
  if (colonRoute) {
    return {
      kind: "tool",
      route: colonRoute,
      model: "",
      promptTokens: 0,
      completionTokens: 0,
      llmRaw: content.trim(),
      routeDurationMs: 0,
      source: "llm",
    };
  }

  const sqlRoute = parseSqlBlockRoute(stripped, allowedTools);
  if (sqlRoute) {
    return {
      kind: "tool",
      route: sqlRoute,
      model: "",
      promptTokens: 0,
      completionTokens: 0,
      llmRaw: content.trim(),
      routeDurationMs: 0,
      source: "llm",
    };
  }

  const fnRoute = parseFunctionStyleToolRoute(stripped, allowedTools);
  if (fnRoute) {
    return {
      kind: "tool",
      route: fnRoute,
      model: "",
      promptTokens: 0,
      completionTokens: 0,
      llmRaw: content.trim(),
      routeDurationMs: 0,
      source: "llm",
    };
  }

  return null;
};

export const parseToolRouteResponse = (
  content: string,
  allowedTools: ReadonlySet<string>,
): IntentRoute | null => {
  const stripped = content
    .replace(/```json\s*/gi, "")
    .replace(/```/g, "")
    .replace(/\s*=>\s*[\s\S]*$/, "")
    .trim();

  const jsonMatch = stripped.match(/\{[\s\S]*\}/)?.[0] ?? (stripped.startsWith("{") ? stripped : null);
  if (jsonMatch) {
    const route = parseJsonToolRoute(jsonMatch, allowedTools);
    if (route) return route;
  }

  const colonRoute = parseToolColonRoute(stripped, allowedTools);
  if (colonRoute) return colonRoute;

  const sqlRoute = parseSqlBlockRoute(stripped, allowedTools);
  if (sqlRoute) return sqlRoute;

  return parseFunctionStyleToolRoute(stripped, allowedTools);
};

export const resolveAgentViaLlm = async (
  llm: ILlmClient,
  task: string,
  tools: ToolDefinition[],
  history?: ConversationHistory | null,
  redis?: Redis | null,
): Promise<LlmAgentResult> => {
  const conversation = history ?? [];
  const routeStarted = Date.now();
  const allowedTools = new Set(tools.map((t) => t.name));

  const cacheKey = buildRouteCacheKey(task, tools, conversation);
  if (redis) {
    const cached = await redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { route: IntentRoute; model: string };
      const route = normalizeRouteArgs(parsed.route);
      return {
        kind: "tool",
        route,
        model: parsed.model,
        promptTokens: 0,
        completionTokens: 0,
        llmRaw: JSON.stringify({ tool: route.toolName, args: route.toolArgs, source: "redis_route_cache" }),
        routeDurationMs: Date.now() - routeStarted,
        cached: true,
        source: "cache",
      };
    }
  }

  const messages = buildLlmRoutingMessages(task, tools, conversation);
  const hasHistory = conversation.length > 0;
  const routingOptions = {
    num_predict: hasHistory ? OLLAMA_REPLY_NUM_PREDICT : OLLAMA_ROUTE_NUM_PREDICT,
    num_ctx: hasHistory ? OLLAMA_REPLY_NUM_CTX : OLLAMA_ROUTE_NUM_CTX,
    format: "json" as const,
  };
  let lastError = `No model returned valid agent JSON. Models: ${llm.models.join(", ")}`;

  for (const model of llm.models) {
    try {
      const result = await llm.chatWithModel(model, messages, routingOptions);
      const parsed = parseAgentResponse(result.message.content, allowedTools);
      const promptTokens = result.prompt_eval_count ?? 0;
      const completionTokens = result.eval_count ?? 0;

      if (!parsed) {
        const preview = result.message.content.replace(/\s+/g, " ").trim().slice(0, 120);
        lastError = `${model} returned unparseable agent JSON: ${preview}`;
        continue;
      }

      if (parsed.kind !== "tool") {
        lastError = `${model} returned reply instead of tool route`;
        continue;
      }

      const resolvedRoute = normalizeRouteArgs(parsed.route);

      return {
        kind: "tool",
        route: resolvedRoute,
        model,
        promptTokens,
        completionTokens,
        llmRaw: result.message.content.trim(),
        routeDurationMs: Date.now() - routeStarted,
        cached: false,
        source: "llm",
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "unknown LLM error";
    }
  }

  throw new Error(lastError);
};

/** @deprecated Use resolveAgentViaLlm */
export const resolveToolViaLlm = resolveAgentViaLlm;
