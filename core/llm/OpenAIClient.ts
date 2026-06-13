import { createLogger } from "../framework/logger";
import {
  CLOUD_HEALTH_TIMEOUT_MS,
  OPENAI_API_URL,
  OPENAI_DEFAULT_MAX_TOKENS,
  OPENAI_HEALTH_URL,
  OPENAI_TEMPERATURE,
} from "./constants";
import type { ILlmClient, LlmChatOptions, LlmChatResult, LlmMessage } from "./types";

const logger = createLogger("core-llm");

interface OpenAIResponse {
  choices: Array<{ message: { content: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export class OpenAIClient implements ILlmClient {
  readonly models: readonly string[];

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
  ) {
    this.models = [model];
  }

  getPrimaryModel = (): string => this.model;
  getProvider = (): string => "gpt";

  chatWithModel = async (
    model: string,
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<LlmChatResult> => {
    const effectiveTimeout = options?.timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);

    try {
      logger.info("llm attempt", { model, current: "chat", next: "openai" });

      const res = await fetch(OPENAI_API_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages,
          temperature: OPENAI_TEMPERATURE,
          max_tokens: options?.num_predict ?? OPENAI_DEFAULT_MAX_TOKENS,
          ...(options?.format === "json" ? { response_format: { type: "json_object" } } : {}),
          ...(options?.stop?.length ? { stop: options.stop } : {}),
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`OpenAI ${model} failed: ${res.status} ${body}`);
      }

      const data = (await res.json()) as OpenAIResponse;

      logger.info("llm success", { model, current: "chat", next: "parse" });
      return {
        message: { content: data.choices[0].message.content },
        prompt_eval_count: data.usage?.prompt_tokens,
        eval_count: data.usage?.completion_tokens,
        model,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`OpenAI ${model} timed out after ${effectiveTimeout / 1000}s`);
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
      const res = await fetch(OPENAI_HEALTH_URL, {
        headers: { authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(CLOUD_HEALTH_TIMEOUT_MS),
      });
      return res.ok ? "reachable" : "unreachable";
    } catch {
      return "unreachable";
    }
  };
}
