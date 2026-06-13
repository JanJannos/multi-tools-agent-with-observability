import type { ConversationHistory } from "../intent/types";
import type { TaskRecord, TraceStep } from "../types";

export const traceStepsToContext = (
  trace: TraceStep[],
): ConversationHistory[number]["trace"] =>
  trace.map((step) => ({
    toolName: step.toolName,
    toolArgs: step.toolArgs,
    result: step.result,
  }));

export const buildConversationHistory = (
  chain: TaskRecord[],
  tracesByTaskId: Map<string, TraceStep[]>,
): ConversationHistory =>
  chain.map((task) => ({
    prompt: task.prompt,
    answer: task.answer,
    trace: traceStepsToContext(tracesByTaskId.get(task.id) ?? []),
  }));
