export type LlmMessageRole = "system" | "user" | "assistant";

export interface LlmMessage {
  role: LlmMessageRole;
  content: string;
}

export interface LlmChatResponse {
  message: { content: string };
  prompt_eval_count?: number;
  eval_count?: number;
}

export interface LlmChatResult extends LlmChatResponse {
  model: string;
}

export interface LlmChatOptions {
  num_predict?: number;
  num_ctx?: number;
  timeoutMs?: number;
  format?: "json";
  stop?: string[];
}

export interface ILlmClient {
  readonly models: readonly string[];
  chat: (messages: LlmMessage[], options?: LlmChatOptions) => Promise<LlmChatResult>;
  chatWithModel: (model: string, messages: LlmMessage[], options?: LlmChatOptions) => Promise<LlmChatResult>;
  checkHealth: () => Promise<string>;
  getPrimaryModel: () => string;
  getProvider: () => string;
  waitForSlot: () => Promise<void>;
}
