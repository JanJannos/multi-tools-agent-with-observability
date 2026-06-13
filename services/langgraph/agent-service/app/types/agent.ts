import type { LlmMessage, TraceStep } from "@observability-agent/core";

export interface ParsedStep {
  thought?: string;
  action?: string;
  actionInput?: Record<string, unknown>;
  finalAnswer?: string;
}

export interface AgentState {
  taskId: string;
  input: string;
  messages: LlmMessage[];
  steps: TraceStep[];
  answer: string | null;
  promptTokens: number;
  completionTokens: number;
}
