import { buildLlmRoutingMessages } from "../intent/LlmToolRouter";
import type { ToolDefinition } from "../tools/BaseTool";
import {
  OLLAMA_PRIME_TIMEOUT_MS,
  OLLAMA_ROUTE_NUM_CTX,
  OLLAMA_ROUTE_NUM_PREDICT,
} from "./constants";
import type { ILlmClient } from "./types";

/** One routing call at service boot so user requests stay inside the 7s deadline. */
export const primeLlmToolRouting = async (
  llm: ILlmClient,
  tools: ToolDefinition[],
): Promise<void> => {
  // Use chat() (full fallback chain) rather than chatWithModel() which bypasses fallbacks.
  await llm.chat(buildLlmRoutingMessages("__boot_probe__", tools), {
    num_predict: OLLAMA_ROUTE_NUM_PREDICT,
    num_ctx: OLLAMA_ROUTE_NUM_CTX,
    timeoutMs: OLLAMA_PRIME_TIMEOUT_MS,
    format: "json",
  });
};
