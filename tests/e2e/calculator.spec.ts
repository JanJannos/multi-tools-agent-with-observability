import { beforeAll, describe, expect, it } from "vitest";
import { evaluate } from "mathjs";
import { runLiveTask, normalizeExpression } from "@observability-agent/core";
import { requireLiveStack } from "./helpers/liveStackSetup";

beforeAll(() => requireLiveStack(), 30_000);

const QUESTIONS = [
  "What is 144 * 33?",
  "Calculate 15% of 2400",
  "What is the square root of 1764?",
  "Compute (89 + 11) * 7",
  "What is 256 divided by 16?",
  "Calculate 2^10",
  "What is 99 + 101?",
  "Compute 3.14 * 25",
  "What is 1000 - 237?",
  "Calculate 50% of 860",
];

describe.sequential("e2e — calculator", () => {
  for (const question of QUESTIONS) {
    it(question, async () => {
      const result = await runLiveTask(question);

      expect(result.status, result.error ?? "task failed").toBe("completed");
      expect(result.answer).toBeTruthy();

      const toolStep = result.trace.find((s) => s.type === "tool_execute");
      expect(toolStep?.tool, "wrong tool selected").toBe("calculator");

      const expression = toolStep?.args?.expression;
      expect(expression, "no expression in trace").toBeTruthy();

      const expected = String(evaluate(normalizeExpression(String(expression))));
      expect(result.answer, `expected answer to contain ${expected}`).toContain(expected);
    });
  }
});
