import { evaluate } from "mathjs";
import { describe, expect, it } from "vitest";
import { isInvalidCalculatorExpression, normalizeExpression } from "@observability-agent/core";

describe("normalizeExpression", () => {
  it("converts ^ to pow()", () => {
    expect(evaluate(normalizeExpression("2^10"))).toBe(1024);
    expect(evaluate(normalizeExpression("(89 + 11) * 7"))).toBe(700);
  });
});

describe("isInvalidCalculatorExpression", () => {
  it("rejects undefined/null/nan/empty", () => {
    expect(isInvalidCalculatorExpression("undefined")).toBe(true);
    expect(isInvalidCalculatorExpression("null")).toBe(true);
    expect(isInvalidCalculatorExpression("nan")).toBe(true);
    expect(isInvalidCalculatorExpression("")).toBe(true);
  });

  it("accepts valid expressions", () => {
    expect(isInvalidCalculatorExpression("860*0.5")).toBe(false);
    expect(isInvalidCalculatorExpression("1000-237")).toBe(false);
  });
});
