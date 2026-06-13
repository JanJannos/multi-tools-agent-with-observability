import { describe, expect, it } from "vitest";
import { parseAgentResponse } from "@observability-agent/core";

describe("parseAgentResponse", () => {
  it("parses tool route JSON", () => {
    const parsed = parseAgentResponse(
      '{"tool":"calculator","args":{"expression":"860*0.5"}}',
      new Set(["calculator"]),
    );
    expect(parsed?.kind).toBe("tool");
    if (parsed?.kind === "tool") {
      expect(parsed.route.toolName).toBe("calculator");
      expect(parsed.route.toolArgs.expression).toBe("860*0.5");
    }
  });
});
