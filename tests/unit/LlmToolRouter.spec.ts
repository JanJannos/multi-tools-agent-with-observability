import { describe, expect, it } from "vitest";
import {
  buildLlmRoutingMessages,
  buildToolRoutingPrompt,
  calculatorTool,
  createDatabaseQueryTool,
  parseToolRouteResponse,
  unitConverterTool,
  weatherTool,
  webSearchTool,
} from "@observability-agent/core";

const routingTools = [
  calculatorTool,
  weatherTool,
  webSearchTool,
  unitConverterTool,
  createDatabaseQueryTool(":memory:"),
];

const calculatorOnly = new Set(["calculator"]);

describe("routing prompt size", () => {
  it("keeps LLM routing prompt small enough for 10s CPU inference", () => {
    const messages = buildLlmRoutingMessages("WHAT IS 99+101", routingTools);
    const chars = messages.reduce((total, message) => total + message.content.length, 0);
    expect(chars).toBeLessThan(750);
    expect(messages).toHaveLength(1);
    expect(buildToolRoutingPrompt(routingTools)).toContain("calculator args.expression");
  });

  it("sends history as single context message on follow-ups", () => {
    const messages = buildLlmRoutingMessages("are u sure ??", routingTools, [
      {
        prompt: "What is 1000 - 237?",
        answer: "763",
        trace: [{ toolName: "calculator", toolArgs: { expression: "1000-237" }, result: "763" }],
      },
    ]);

    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].role).toBe("user");
    expect(messages[1].content).toContain("What is 1000 - 237?");
    expect(messages[1].content).toContain("763");
    expect(messages[1].content).toContain("are u sure ??");
  });
});

describe("parseToolRouteResponse", () => {
  it("accepts bare calculator args JSON from small models", () => {
    expect(parseToolRouteResponse('{ "expression": "sqrt(1764)" }', calculatorOnly)).toEqual({
      toolName: "calculator",
      toolArgs: { expression: "sqrt(1764)" },
    });
  });

  it("repairs truncated tool JSON from token limit", () => {
    expect(
      parseToolRouteResponse(
        '{"tool":"unit_converter","args":{"value":72,"from":"fahrenheit","to":"celsius',
        new Set(["unit_converter"]),
      ),
    ).toEqual({
      toolName: "unit_converter",
      toolArgs: { value: 72, from: "fahrenheit", to: "celsius" },
    });
  });

  it("strips parentheses from tool names small models echo from the catalog", () => {
    expect(
      parseToolRouteResponse(
        '{"tool":"calculator(expression)","args":{"expression":"144*33"}}',
        calculatorOnly,
      ),
    ).toEqual({
      toolName: "calculator",
      toolArgs: { expression: "144*33" },
    });
  });

  it("accepts standard tool envelope from LLM", () => {
    expect(
      parseToolRouteResponse(
        '{"tool":"calculator","args":{"expression":"99+101"}}',
        calculatorOnly,
      ),
    ).toEqual({
      toolName: "calculator",
      toolArgs: { expression: "99+101" },
    });
  });
});
