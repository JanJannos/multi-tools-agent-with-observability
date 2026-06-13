import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTaskRoutes, createErrorHandler, TASK_NOT_FOUND_BODY } from "@observability-agent/core";
import { createTaskController } from "../../services/backend/observability-agent/app/controllers/taskController";
import type { AgentProxyService } from "../../services/backend/observability-agent/app/services/AgentProxyService";

const MOCK_TASK_ID = "dddddddd-dddd-dddd-dddd-dddddddddddd";

const mockProxy = {
  createTask: vi.fn().mockResolvedValue({
    task_id: MOCK_TASK_ID,
    status: "running",
    answer: null,
    latency_ms: null,
    tokens: null,
    trace: [],
  }),
  getTask: vi.fn().mockRejectedValue(
    Object.assign(new Error("Task not found"), { status: 404 }),
  ),
  getConversation: vi.fn().mockRejectedValue(
    Object.assign(new Error("Conversation not found"), { status: 404 }),
  ),
} as unknown as AgentProxyService;

let server: ReturnType<typeof createServer>;
let port: number;

beforeAll(
  () =>
    new Promise<void>((resolve) => {
      const app = express();
      app.use(express.json());
      const taskController = createTaskController(mockProxy);
      app.use("/", createTaskRoutes(taskController));
      app.use(createErrorHandler());
      server = createServer(app);
      server.listen(0, () => {
        port = (server.address() as AddressInfo).port;
        resolve();
      });
    }),
);

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("observability-agent-service — POST /task", () => {
  it("proxies valid task to agent-service and returns 200", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "What is 2 + 2?" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.task_id).toBe(MOCK_TASK_ID);
    expect(mockProxy.createTask).toHaveBeenCalledWith("What is 2 + 2?", undefined);
  });

  it("returns 400 when task field is missing", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(typeof body.error).toBe("string");
  });

  it("returns 400 for an empty task string", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "   " }),
    });
    expect(res.status).toBe(400);
  });

  it("forwards previous_task_id to the proxy", async () => {
    const prevId = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
    await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "follow-up", previous_task_id: prevId }),
    });
    expect(mockProxy.createTask).toHaveBeenCalledWith("follow-up", prevId);
  });
});

describe("observability-agent-service — GET /tasks/:task_id", () => {
  it("returns 404 with error body when agent-service returns 404", async () => {
    const res = await fetch(`http://localhost:${port}/tasks/ffffffff-ffff-ffff-ffff-ffffffffffff`);
    expect(res.status).toBe(404);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toHaveProperty("error");
  });

  it("returns 200 with task data when agent-service responds successfully", async () => {
    const mockTask = {
      task_id: MOCK_TASK_ID,
      status: "completed",
      answer: "4",
      latency_ms: 900,
      tokens: { prompt: 40, completion: 5 },
      trace: [],
    };
    vi.mocked(mockProxy.getTask).mockResolvedValueOnce(mockTask as never);

    const res = await fetch(`http://localhost:${port}/tasks/${MOCK_TASK_ID}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.task_id).toBe(MOCK_TASK_ID);
  });
});
