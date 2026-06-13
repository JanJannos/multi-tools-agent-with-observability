export type TaskStatus = "running" | "completed" | "failed";

export type TraceStepType =
  | "request"
  | "tool_catalog"
  | "llm_route"
  | "tool_execute"
  | "llm_synthesize"
  | "response"
  | "error"
  | "tool_call"
  | "final";

export interface TraceStep {
  stepIndex: number;
  type: TraceStepType;
  reasoning?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  result?: string | null;
  cached?: boolean;
  durationMs?: number;
  timestamp: string;
}

export interface TokenUsage {
  prompt: number;
  completion: number;
}

export interface TaskRecord {
  id: string;
  prompt: string;
  status: TaskStatus;
  answer: string | null;
  error: string | null;
  latencyMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  createdAt: string;
  completedAt: string | null;
  previousTaskId: string | null;
}

export interface ConversationTurn {
  task_id: string;
  prompt: string;
  answer: string | null;
  status: TaskStatus;
  trace: ApiTraceItem[];
}

export interface ConversationResponse {
  conversation_id: string;
  turns: ConversationTurn[];
}

export interface ApiTraceItem {
  step: number;
  type: TraceStepType;
  phase?: string;
  reasoning?: string;
  tool?: string;
  input?: Record<string, unknown> | string;
  output?: string | null;
  args?: Record<string, unknown>;
  result?: string | null;
  cached?: boolean;
  duration_ms?: number;
}

export interface TaskResponse {
  task_id: string;
  status: TaskStatus;
  answer: string | null;
  latency_ms: number | null;
  tokens: TokenUsage | null;
  trace: ApiTraceItem[];
  error?: string;
  execution_mode?: "llm_tool";
  deadline_ms?: number;
}

export interface HealthStatus {
  status: "ok" | "degraded";
  services: Record<string, string>;
  model: string;
  models?: string[];
  uptime_seconds: number;
}
