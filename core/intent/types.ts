export interface IntentRoute {
  toolName: string;
  toolArgs: Record<string, unknown>;
}

export interface LlmToolRouteResult {
  kind: "tool";
  route: IntentRoute;
  model: string;
  promptTokens: number;
  completionTokens: number;
  llmRaw: string;
  routeDurationMs: number;
  cached?: boolean;
  source?: "llm" | "cache";
}

export type LlmAgentResult = LlmToolRouteResult;

export interface ConversationTurnContext {
  prompt: string;
  answer: string | null;
  trace: Array<{
    toolName?: string;
    toolArgs?: Record<string, unknown>;
    result?: string | null;
  }>;
}

export type ConversationHistory = ConversationTurnContext[];

/** @deprecated Use ConversationHistory */
export type PriorTaskContext = ConversationTurnContext;
