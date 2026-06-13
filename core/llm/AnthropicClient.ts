import { createLogger } from "../framework/logger";
import {
  ANTHROPIC_API_URL,
  ANTHROPIC_DEFAULT_MAX_TOKENS,
  ANTHROPIC_HEALTH_URL,
  ANTHROPIC_VERSION,
  CLOUD_HEALTH_TIMEOUT_MS,
} from "./constants";
import type { ILlmClient, LlmChatOptions, LlmChatResult, LlmMessage } from "./types";

const logger = createLogger("core-llm");

interface AnthropicResponse {
  content: Array<{ type: string; text: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}

export class AnthropicClient implements ILlmClient {
  readonly models: readonly string[];

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
  ) {
    this.models = [model];
  }

  getPrimaryModel = (): string => this.model;
  getProvider = (): string => "claude";

  chatWithModel = async (
    model: string,
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<LlmChatResult> => {
    const systemParts = messages.filter((m) => m.role === "system").map((m) => m.content);
    const userMessages = messages.filter((m) => m.role !== "system");

    let system = systemParts.join("\n");
    if (options?.format === "json") {
      system = system ? `${system}\n\nRespond ONLY with valid JSON.` : "Respond ONLY with valid JSON.";
    }

    const effectiveTimeout = options?.timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);

    try {
      logger.info("llm attempt", { model, current: "chat", next: "anthropic" });

      const res = await fetch(ANTHROPIC_API_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": this.apiKey,
          "anthropic-version": ANTHROPIC_VERSION,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          max_tokens: options?.num_predict ?? ANTHROPIC_DEFAULT_MAX_TOKENS,
          messages: userMessages,
          ...(system ? { system } : {}),
          ...(options?.stop?.length ? { stop_sequences: options.stop } : {}),
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Anthropic ${model} failed: ${res.status} ${body}`);
      }

      const data = (await res.json()) as AnthropicResponse;
      const content = data.content.find((c) => c.type === "text")?.text ?? "";

      logger.info("llm success", { model, current: "chat", next: "parse" });
      return {
        message: { content },
        prompt_eval_count: data.usage?.input_tokens,
        eval_count: data.usage?.output_tokens,
        model,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Anthropic ${model} timed out after ${effectiveTimeout / 1000}s`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };

  chat = (messages: LlmMessage[], options?: LlmChatOptions): Promise<LlmChatResult> =>
    this.chatWithModel(this.model, messages, options);

  waitForSlot = async (): Promise<void> => {};

  checkHealth = async (): Promise<string> => {
    try {
      const res = await fetch(ANTHROPIC_HEALTH_URL, {
        headers: { "x-api-key": this.apiKey, "anthropic-version": ANTHROPIC_VERSION },
        signal: AbortSignal.timeout(CLOUD_HEALTH_TIMEOUT_MS),
      });
      return res.ok ? "reachable" : "unreachable";
    } catch {
      return "unreachable";
    }
  };
}
