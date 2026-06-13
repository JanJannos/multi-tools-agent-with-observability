import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createTaskRoutes,
  createErrorHandler,
  TASK_NOT_FOUND_BODY,
} from "@observability-agent/core";
import { createTaskController } from "../../services/langgraph/agent-service/app/controllers/taskController";
import type { AgentService } from "../../services/langgraph/agent-service/app/services/AgentService";

const MOCK_TASK_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

const mockAgentService = {
  startTask: vi.fn().mockResolvedValue({
    task_id: MOCK_TASK_ID,
    status: "running",
    answer: null,
    latency_ms: null,
    tokens: null,
    trace: [],
    execution_mode: "llm_tool",
  }),
  getTask: vi.fn().mockResolvedValue(null),
  getConversation: vi.fn().mockResolvedValue(null),
} as unknown as AgentService;

let server: ReturnType<typeof createServer>;
let port: number;

beforeAll(
  () =>
    new Promise<void>((resolve) => {
      const app = express();
      app.use(express.json());
      const taskController = createTaskController(mockAgentService);
      app.use("/", createTaskRoutes(taskController));
      app.use(createErrorHandler({ validateWithZod: true }));
      server = createServer(app);
      server.listen(0, () => {
        port = (server.address() as AddressInfo).port;
        resolve();
      });
    }),
);

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("agent-service — POST /task input validation", () => {
  it("returns 202 with task_id for a valid request", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "What is 2 + 2?" }),
    });
    expect(res.status).toBe(202);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.task_id).toBe(MOCK_TASK_ID);
    expect(body.status).toBe("running");
    expect(body.execution_mode).toBe("llm_tool");
  });

  it("returns 400 for an empty task string", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when task field is absent", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 for an invalid previous_task_id (not a UUID)", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "hello", previous_task_id: "not-a-uuid" }),
    });
    expect(res.status).toBe(400);
  });

  it("accepts a valid previous_task_id UUID alongside the task", async () => {
    const res = await fetch(`http://localhost:${port}/task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task: "follow-up question",
        previous_task_id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      }),
    });
    expect(res.status).toBe(202);
  });
});

describe("agent-service — GET /tasks/:task_id", () => {
  it("returns 404 for an unknown task ID", async () => {
    const res = await fetch(`http://localhost:${port}/tasks/cccccccc-cccc-cccc-cccc-cccccccccccc`);
    expect(res.status).toBe(404);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toHaveProperty("error");
  });

  it("returns the mock task when service returns data", async () => {
    const mockTask = {
      task_id: MOCK_TASK_ID,
      status: "completed",
      answer: "4",
      latency_ms: 1200,
      tokens: { prompt: 50, completion: 10 },
      trace: [],
    };
    vi.mocked(mockAgentService.getTask).mockResolvedValueOnce(mockTask as never);

    const res = await fetch(`http://localhost:${port}/tasks/${MOCK_TASK_ID}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.task_id).toBe(MOCK_TASK_ID);
    expect(body.status).toBe("completed");
  });
});
