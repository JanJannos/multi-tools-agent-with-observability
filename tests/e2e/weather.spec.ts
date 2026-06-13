import { beforeAll, describe, expect, it } from "vitest";
import { runLiveTask } from "@observability-agent/core";
import { requireLiveStack } from "./helpers/liveStackSetup";

beforeAll(() => requireLiveStack(), 30_000);

const QUESTIONS = [
  "What is the weather in Tel Aviv?",
  "Current weather in New York",
  "What's the weather like in London?",
  "Weather in Tokyo today",
  "Weather in Paris today",
  "Current weather in Berlin",
  "What is the weather in Sydney?",
  "Weather in Chicago",
  "Current weather in Rome",
  "What's the weather like in Dubai?",
];

describe.sequential("e2e — weather", () => {
  for (const question of QUESTIONS) {
    it(question, async () => {
      const result = await runLiveTask(question);

      expect(result.status, result.error ?? "task failed").toBe("completed");
      expect(result.answer).toBeTruthy();

      const toolStep = result.trace.find((s) => s.type === "tool_execute");
      expect(toolStep?.tool, "wrong tool selected").toBe("weather");

      expect(result.answer!.length, "answer too short").toBeGreaterThan(10);
      expect(result.answer).toMatch(/°C|°F|temperature|weather|sunny|cloudy|rain|wind/i);
    });
  }
});
