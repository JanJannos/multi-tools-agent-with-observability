import { resolveApiGatewayUrl } from "../constants/api";
import { TASK_POLL_INTERVAL_MS, taskPollMaxAttempts } from "../constants/polling";
import { OLLAMA_TIMEOUT_MS } from "../llm/constants";
import type { ConversationResponse, TaskResponse } from "../types";
import { sleep } from "../utils/async";

export interface TaskApiClientOptions {
  baseUrl?: string;
  deadlineMs?: number;
  pollIntervalMs?: number;
}

export const createTaskApiClient = (options: TaskApiClientOptions = {}) => {
  const baseUrl = options.baseUrl ?? resolveApiGatewayUrl();
  const deadlineMs = options.deadlineMs ?? OLLAMA_TIMEOUT_MS;
  const pollIntervalMs = options.pollIntervalMs ?? TASK_POLL_INTERVAL_MS;
  const maxAttempts = taskPollMaxAttempts(deadlineMs);

  const fetchTask = async (taskId: string, signal?: AbortSignal): Promise<TaskResponse> => {
    const response = await fetch(`${baseUrl}/tasks/${taskId}`, { signal });
    const data = (await response.json()) as TaskResponse & { error?: string };
    if (!response.ok) throw new Error(data.error ?? `Poll failed (${response.status})`);
    return data;
  };

  const fetchConversation = async (
    taskId: string,
    signal?: AbortSignal,
  ): Promise<ConversationResponse> => {
    const response = await fetch(`${baseUrl}/tasks/${taskId}/conversation`, { signal });
    const data = (await response.json()) as ConversationResponse & { error?: string };
    if (!response.ok) throw new Error(data.error ?? `Conversation fetch failed (${response.status})`);
    return data;
  };

  const submitTask = async (task: string, previousTaskId?: string): Promise<TaskResponse> => {
    const response = await fetch(`${baseUrl}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task,
        ...(previousTaskId ? { previous_task_id: previousTaskId } : {}),
      }),
    });
    const data = (await response.json()) as TaskResponse & { error?: string };
    if (!response.ok) throw new Error(data.error ?? `POST /task failed (${response.status})`);
    return data;
  };

  const pollTask = async (
    taskId: string,
    onProgress?: (data: TaskResponse) => void,
    abortSignal?: AbortSignal,
    deadlineOverrideMs?: number,
  ): Promise<TaskResponse> => {
    const deadline = Date.now() + (deadlineOverrideMs ?? deadlineMs);
    while (true) {
      if (abortSignal?.aborted) throw new DOMException("Aborted", "AbortError");
      const data = await fetchTask(taskId);
      onProgress?.(data);
      if (data.status === "completed" || data.status === "failed") {
        if (data.status === "failed") throw new Error(data.error ?? "Task failed");
        return data;
      }
      if (Date.now() >= deadline) {
        throw new Error(`Task did not finish within ${deadlineOverrideMs ?? deadlineMs}ms`);
      }
      await sleep(pollIntervalMs);
    }
  };

  const runTask = async (task: string, previousTaskId?: string): Promise<TaskResponse> => {
    const created = await submitTask(task, previousTaskId);
    if (created.status !== "running") {
      if (created.status === "failed") throw new Error(created.error ?? "Task failed");
      return created;
    }
    return pollTask(created.task_id);
  };

  const isStackReady = async (): Promise<boolean> => {
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(deadlineMs) });
      if (!res.ok) return false;
      const health = (await res.json()) as {
        status?: string;
        services?: Record<string, string>;
      };
      return (
        health.status === "ok" &&
        health.services?.ollama === "reachable" &&
        health.services?.["agent-service"] === "reachable"
      );
    } catch {
      return false;
    }
  };

  const fetchHealth = async (): Promise<{ model: string; provider: string } | null> => {
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const data = (await res.json()) as { model?: string; provider?: string };
      return { model: data.model ?? "unknown", provider: data.provider ?? "unknown" };
    } catch {
      return null;
    }
  };

  const clearCache = async (): Promise<void> => {
    await fetch(`${baseUrl}/cache`, { method: "DELETE" });
  };

  return { baseUrl, fetchTask, fetchConversation, submitTask, pollTask, runTask, isStackReady, fetchHealth, clearCache };
};

const defaultClient = createTaskApiClient();

export const taskApiClient = defaultClient;
export const runLiveTask = defaultClient.runTask;
export const isLiveStackReady = defaultClient.isStackReady;
