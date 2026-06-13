import type { TaskRecord, TaskResponse, TraceStep, TraceStepType } from "../types";

export const TRACE_PHASE_LABELS: Record<TraceStepType, string> = {
  request: "Request received",
  tool_catalog: "Tools offered to LLM",
  llm_route: "LLM tool routing",
  tool_execute: "Tool execution",
  llm_synthesize: "LLM answer synthesis",
  response: "Response returned",
  error: "Error",
  tool_call: "Tool call",
  final: "Final",
};

export const TRACE_PIPELINE_HINT =
  "request → tool_catalog → llm_route → tool_execute → response";

export const toApiTrace = (steps: TraceStep[]): TaskResponse["trace"] =>
  steps.map((step) => ({
    step: step.stepIndex,
    type: step.type,
    phase: TRACE_PHASE_LABELS[step.type] ?? step.type,
    reasoning: step.reasoning,
    tool: step.toolName,
    input: step.toolArgs,
    output: step.result,
    args: step.toolArgs,
    result: step.result,
    cached: step.cached,
    duration_ms: step.durationMs,
  }));

export const toTaskResponse = (
  task: TaskRecord | null,
  trace: TraceStep[],
): TaskResponse | null => {
  if (!task) return null;
  return {
    task_id: task.id,
    status: task.status,
    answer: task.answer,
    latency_ms: task.latencyMs,
    tokens:
      task.promptTokens !== null && task.completionTokens !== null
        ? { prompt: task.promptTokens, completion: task.completionTokens }
        : null,
    trace: toApiTrace(trace),
    error: task.error ?? undefined,
  };
};
