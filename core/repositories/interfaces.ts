import type { TaskRecord, TraceStep } from "../types";

export interface ITaskRepository {
  create: (prompt: string, previousTaskId?: string) => Promise<string>;
  findAll: (limit: number, offset: number) => Promise<TaskRecord[]>;
  findById: (taskId: string) => Promise<TaskRecord | null>;
  findConversationChain: (taskId: string) => Promise<TaskRecord[]>;
  complete: (
    taskId: string,
    answer: string,
    latencyMs: number,
    promptTokens: number,
    completionTokens: number,
  ) => Promise<void>;
  fail: (taskId: string, error: string, latencyMs: number) => Promise<void>;
}

export interface ITraceRepository {
  save: (taskId: string, step: TraceStep) => Promise<void>;
  replaceStep: (taskId: string, step: TraceStep) => Promise<void>;
  updateToolResult: (
    taskId: string,
    stepIndex: number,
    result: string,
    cached: boolean,
    durationMs: number,
  ) => Promise<void>;
  findByTaskId: (taskId: string) => Promise<TraceStep[]>;
}
