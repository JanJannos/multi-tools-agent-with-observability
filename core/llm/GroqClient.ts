import { createLogger } from "../framework/logger";
import {
  CLOUD_HEALTH_TIMEOUT_MS,
  GROQ_API_URL,
  GROQ_DEFAULT_MAX_TOKENS,
  GROQ_HEALTH_URL,
  GROQ_RETRY_AFTER_MAX_S,
  GROQ_TEMPERATURE,
} from "./constants";
import type { ILlmClient, LlmChatOptions, LlmChatResult, LlmMessage } from "./types";

const logger = createLogger("core-llm");

class SmoothRateLimiter {
  private lastSlotAt = 0;
  private queue = Promise.resolve();

  constructor(private readonly maxPerMinute: number) {}

  acquire(): Promise<void> {
    const intervalMs = Math.ceil(60_000 / this.maxPerMinute);
    const prev = this.queue;
    const slot = prev.then(async () => {
      const wait = this.lastSlotAt + intervalMs - Date.now();
      if (wait > 0) {
        logger.info("groq rate limiter waiting", { waitMs: wait });
        await new Promise<void>((r) => setTimeout(r, wait));
      }
      this.lastSlotAt = Date.now();
    });
    this.queue = slot.catch(() => {});
    return slot;
  }
}

export class GroqClient implements ILlmClient {
  readonly models: readonly string[];
  private readonly limiter: SmoothRateLimiter;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
    maxRequestsPerMinute: number,
  ) {
    this.limiter = new SmoothRateLimiter(maxRequestsPerMinute);
    this.models = [model];
  }

  getPrimaryModel = (): string => this.model;
  getProvider = (): string => "groq";

  chatWithModel = async (
    model: string,
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<LlmChatResult> => {
    await this.limiter.acquire();

    const effectiveTimeout = options?.timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);

    try {
      logger.info("llm attempt", { model, current: "chat", next: "groq" });

      const res = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages,
          temperature: GROQ_TEMPERATURE,
          max_tokens: options?.num_predict ?? GROQ_DEFAULT_MAX_TOKENS,
          ...(options?.format === "json" ? { response_format: { type: "json_object" } } : {}),
          ...(options?.stop?.length ? { stop: options.stop } : {}),
        }),
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after") ?? 2);
        if (retryAfter > GROQ_RETRY_AFTER_MAX_S) {
          logger.error("groq rate limited", { model, retryAfterSeconds: retryAfter });
          throw new Error(`Groq rate limited (429) — retry after ${retryAfter}s`);
        }
        await new Promise((r) => setTimeout(r, retryAfter * 1000));
        return this.chatWithModel(model, messages, options);
      }

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Groq ${model} failed: ${res.status} ${body}`);
      }

      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      logger.info("llm success", { model, current: "chat", next: "parse" });
      return {
        message: { content: data.choices[0].message.content },
        prompt_eval_count: data.usage?.prompt_tokens,
        eval_count: data.usage?.completion_tokens,
        model,
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Groq ${model} timed out after ${effectiveTimeout / 1000}s`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };

  chat = (messages: LlmMessage[], options?: LlmChatOptions): Promise<LlmChatResult> =>
    this.chatWithModel(this.model, messages, options);

  waitForSlot = (): Promise<void> => this.limiter.acquire();

  checkHealth = async (): Promise<string> => {
    try {
      const res = await fetch(GROQ_HEALTH_URL, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(CLOUD_HEALTH_TIMEOUT_MS),
      });
      return res.ok ? "reachable" : "unreachable";
    } catch {
      return "unreachable";
    }
  };
}
