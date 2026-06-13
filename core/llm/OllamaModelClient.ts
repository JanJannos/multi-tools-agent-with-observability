import {
  DEFAULT_OLLAMA_REQUEST_TIMEOUT_MS,
  OLLAMA_CHAT_PATH,
  OLLAMA_DEFAULT_NUM_CTX,
  OLLAMA_DEFAULT_NUM_PREDICT,
  OLLAMA_DEFAULT_TEMPERATURE,
  OLLAMA_DEFAULT_TOP_K,
  OLLAMA_DEFAULT_TOP_P,
  OLLAMA_KEEP_ALIVE,
  OLLAMA_ROUTE_NUM_PREDICT,
  OLLAMA_ROUTE_TOP_K,
  OLLAMA_ROUTE_TOP_P,
} from "./constants";
import type { LlmChatOptions, LlmChatResponse, LlmMessage } from "./types";

export const chatOllamaModel = async (
  baseUrl: string,
  model: string,
  messages: LlmMessage[],
  options?: LlmChatOptions,
  timeoutMs: number = DEFAULT_OLLAMA_REQUEST_TIMEOUT_MS,
): Promise<LlmChatResponse> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const isRouting = options?.num_predict === OLLAMA_ROUTE_NUM_PREDICT;

  try {
    const response = await fetch(`${baseUrl}${OLLAMA_CHAT_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        keep_alive: OLLAMA_KEEP_ALIVE,
        ...(options?.format ? { format: options.format } : {}),
        options: {
          num_predict: options?.num_predict ?? OLLAMA_DEFAULT_NUM_PREDICT,
          num_ctx: options?.num_ctx ?? OLLAMA_DEFAULT_NUM_CTX,
          temperature: OLLAMA_DEFAULT_TEMPERATURE,
          top_k: isRouting ? OLLAMA_ROUTE_TOP_K : OLLAMA_DEFAULT_TOP_K,
          top_p: isRouting ? OLLAMA_ROUTE_TOP_P : OLLAMA_DEFAULT_TOP_P,
          ...(options?.stop?.length ? { stop: options.stop } : {}),
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama ${model} failed: ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as LlmChatResponse;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Ollama ${model} timed out after ${timeoutMs / 1000}s`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};
