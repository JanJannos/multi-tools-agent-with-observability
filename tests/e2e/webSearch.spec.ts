import { beforeAll, describe, expect, it } from "vitest";
import { runLiveTask } from "@observability-agent/core";
import { requireLiveStack } from "./helpers/liveStackSetup";

beforeAll(() => requireLiveStack(), 30_000);

const QUESTIONS = [
  "Who invented the World Wide Web?",
  "What is LangGraph used for?",
  "Latest news about renewable energy",
  "Population of Israel 2024",
  "Who discovered gravity?",
  "What is PostgreSQL used for?",
  "How does photosynthesis work?",
  "Where is the Eiffel Tower located?",
  "What is the capital of France?",
  "Latest news about artificial intelligence",
];

describe.sequential("e2e — web search", () => {
  for (const question of QUESTIONS) {
    it(question, async () => {
      const result = await runLiveTask(question);

      expect(result.status, result.error ?? "task failed").toBe("completed");
      expect(result.answer).toBeTruthy();

      const toolStep = result.trace.find((s) => s.type === "tool_execute");
      expect(toolStep?.tool, "wrong tool selected").toBe("web_search");

      expect(result.answer!.length, "answer too short").toBeGreaterThan(10);
    });
  }
});
