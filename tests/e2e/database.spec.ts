import { beforeAll, describe, expect, it } from "vitest";
import { runLiveTask } from "@observability-agent/core";
import { requireLiveStack } from "./helpers/liveStackSetup";

beforeAll(() => requireLiveStack(), 30_000);

const QUESTIONS = [
  "List all electronics products in the catalog",
  "What are the 3 most expensive products?",
  "How many products are in each category?",
  "Show orders with product names joined",
  "List all furniture products in the catalog",
  "What are the 3 cheapest products?",
  "Show all products sorted by price",
  "How many orders are pending?",
  "List products with stock below 50",
  "Show total quantity ordered per product",
];

describe.sequential("e2e — database query", () => {
  for (const question of QUESTIONS) {
    it(question, async () => {
      const result = await runLiveTask(question);

      expect(result.status, result.error ?? "task failed").toBe("completed");
      expect(result.answer).toBeTruthy();

      const toolStep = result.trace.find((s) => s.type === "tool_execute");
      expect(toolStep?.tool, "wrong tool selected").toBe("database_query");

      const answer = result.answer!.trim();
      expect(answer.length, "answer too short").toBeGreaterThan(3);
    });
  }
});
