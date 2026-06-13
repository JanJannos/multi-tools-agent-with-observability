import { checkOllamaModelsUp } from "../health/checkOllamaModelsUp";
import { createLogger } from "../framework/logger";
import { chatOllamaModel } from "./OllamaModelClient";
import type { ILlmClient, LlmChatOptions, LlmChatResult, LlmMessage } from "./types";

const logger = createLogger("core-llm");

const isTransientError = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("network") ||
    msg.includes("socket")
  );
};

const withRetry = async <T>(
  fn: () => Promise<T>,
  maxAttempts: number,
  baseDelayMs: number,
  label: string,
): Promise<T> => {
  let lastError: Error = new Error("unknown");
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === maxAttempts || !isTransientError(error)) throw lastError;
      const delay = Math.random() * baseDelayMs * 2 ** (attempt - 1);
      logger.warn("llm transient error, retrying", {
        label,
        attempt,
        maxAttempts,
        delayMs: Math.round(delay),
        error: lastError.message,
      });
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
};

export class MultiModelLlmClient implements ILlmClient {
  readonly models: readonly string[];

  constructor(
    private readonly baseUrl: string,
    models: string[],
    private readonly timeoutMs: number,
  ) {
    if (models.length === 0) {
      throw new Error("At least one Ollama model is required");
    }
    this.models = models;
  }

  getPrimaryModel = (): string => this.models[0];
  getProvider = (): string => "local";

  chatWithModel = async (
    model: string,
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<LlmChatResult> => {
    logger.info("llm attempt", { model, current: "chat", next: "ollama" });
    const response = await withRetry(
      () => chatOllamaModel(this.baseUrl, model, messages, options, options?.timeoutMs ?? this.timeoutMs),
      2,
      500,
      model,
    );
    logger.info("llm success", { model, current: "chat", next: "parse" });
    return { ...response, model };
  };

  chat = async (messages: LlmMessage[], options?: LlmChatOptions): Promise<LlmChatResult> => {
    let lastError: Error | null = null;

    for (const model of this.models) {
      try {
        logger.info("llm attempt", { model, current: "chat", next: "ollama" });
        return await this.chatWithModel(model, messages, options);
      } catch (error) {
        const message = error instanceof Error ? error.message : "unknown error";
        lastError = error instanceof Error ? error : new Error(message);
        logger.info("llm failed, trying next model", {
          model,
          message,
          remaining: this.models.filter((m) => m !== model).join(","),
        });
      }
    }

    throw lastError ?? new Error(`All LLM models failed: ${this.models.join(", ")}`);
  };

  checkHealth = async (): Promise<string> =>
    checkOllamaModelsUp(this.baseUrl, [...this.models]);

  waitForSlot = async (): Promise<void> => {};
}
