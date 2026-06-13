import { createLogger } from "@observability-agent/core";
import type { ConversationResponse, TaskResponse } from "@observability-agent/core";

const SERVICE_NAME = "observability-agent-service";
const logger = createLogger(SERVICE_NAME);

export class AgentProxyService {
  constructor(private readonly agentServiceUrl: string) {}

  private forward = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const url = `${this.agentServiceUrl}${path}`;
    logger.hop(SERVICE_NAME, "agent-service", {
      current: init?.method ?? "GET",
      next: path,
      payload: init?.body ?? null,
    });

    const response = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });

    const body = (await response.json()) as T & { error?: string };
    if (!response.ok) {
      const err = new Error(body.error ?? `Agent service error: ${response.status}`);
      (err as Error & { status: number }).status = response.status;
      throw err;
    }
    return body;
  };

  createTask = async (task: string, previousTaskId?: string): Promise<TaskResponse> =>
    this.forward<TaskResponse>("/task", {
      method: "POST",
      body: JSON.stringify({ task, previous_task_id: previousTaskId }),
    });

  getTasks = async (limit = 50, offset = 0): Promise<import("@observability-agent/core").TaskRecord[]> =>
    this.forward(`/tasks?limit=${limit}&offset=${offset}`);

  getTask = async (taskId: string): Promise<TaskResponse> => this.forward<TaskResponse>(`/tasks/${taskId}`);

  getConversation = async (taskId: string): Promise<ConversationResponse> =>
    this.forward<ConversationResponse>(`/tasks/${taskId}/conversation`);

  clearCache = async (): Promise<{ cleared: boolean }> =>
    this.forward<{ cleared: boolean }>("/cache", { method: "DELETE" });
}
