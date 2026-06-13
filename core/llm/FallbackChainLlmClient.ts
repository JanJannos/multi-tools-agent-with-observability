import { createLogger } from "../framework/logger";
import type { ILlmClient, LlmChatOptions, LlmChatResult, LlmMessage } from "./types";

const logger = createLogger("core-llm");

export class FallbackChainLlmClient implements ILlmClient {
  readonly models: readonly string[];

  constructor(private readonly clients: ILlmClient[]) {
    if (clients.length === 0) throw new Error("FallbackChainLlmClient requires at least one client");
    this.models = clients.flatMap((c) => [...c.models]);
  }

  getPrimaryModel = (): string => this.clients[0].getPrimaryModel();
  getProvider = (): string => this.clients[0].getProvider();

  chatWithModel = async (
    model: string,
    messages: LlmMessage[],
    options?: LlmChatOptions,
  ): Promise<LlmChatResult> => {
    const owner = this.clients.find((c) => c.models.includes(model));
    if (owner) return owner.chatWithModel(model, messages, options);
    return this.chat(messages, options);
  };

  chat = async (messages: LlmMessage[], options?: LlmChatOptions): Promise<LlmChatResult> => {
    let lastError: Error = new Error("All LLM providers failed");
    for (const client of this.clients) {
      try {
        return await client.chat(messages, options);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        logger.warn("llm provider failed, trying next", {
          provider: client.getPrimaryModel(),
          error: lastError.message,
        });
      }
    }
    throw lastError;
  };

  checkHealth = async (): Promise<string> => {
    for (const client of this.clients) {
      const status = await client.checkHealth();
      if (status === "reachable") return "reachable";
    }
    return "unreachable";
  };

  waitForSlot = (): Promise<void> => this.clients[0].waitForSlot();
}
