import { beforeAll, describe, expect, it } from "vitest";
import convert from "convert-units";
import { runLiveTask, normalizeUnit } from "@observability-agent/core";
import { requireLiveStack } from "./helpers/liveStackSetup";

beforeAll(() => requireLiveStack(), 30_000);

const SLUG_TO_CODE: Record<string, string> = {
  mile: "mi", kilometer: "km", fahrenheit: "F", celsius: "C",
  "gallon-us": "gal", liter: "l", foot: "ft", centimeter: "cm",
  pound: "lb", kilogram: "kg", meter: "m", gram: "g", ounce: "oz",
};

const QUESTIONS = [
  "Convert 100 miles to km",
  "Convert 72 fahrenheit to celsius",
  "Convert 5 gallons to liters",
  "Convert 180 cm to feet",
  "Convert 10 kg to pounds",
  "Convert 32 celsius to fahrenheit",
  "Convert 2 meters to feet",
  "Convert 500 grams to ounces",
  "Convert 25 miles to km",
  "Convert 1.5 liters to gallons",
];

describe.sequential("e2e — unit converter", () => {
  for (const question of QUESTIONS) {
    it(question, async () => {
      const result = await runLiveTask(question);

      expect(result.status, result.error ?? "task failed").toBe("completed");
      expect(result.answer).toBeTruthy();

      const toolStep = result.trace.find((s) => s.type === "tool_execute");
      expect(toolStep?.tool, "wrong tool selected").toBe("unit_converter");

      const args = toolStep?.args as { value?: number; from?: string; to?: string } | undefined;
      expect(args?.value, "no value in trace args").toBeTruthy();
      expect(args?.from, "no from unit in trace args").toBeTruthy();
      expect(args?.to, "no to unit in trace args").toBeTruthy();

      const fromCode = SLUG_TO_CODE[normalizeUnit(String(args!.from))] ?? normalizeUnit(String(args!.from));
      const toCode = SLUG_TO_CODE[normalizeUnit(String(args!.to))] ?? normalizeUnit(String(args!.to));
      const expected = convert(Number(args!.value)).from(fromCode as never).to(toCode as never);
      const rounded = Math.round(expected);
      const prefix = String(expected).slice(0, 3);
      const answer = result.answer ?? "";

      expect(
        answer.includes(prefix) || answer.includes(String(rounded)),
        `expected ~${expected} in answer, got: ${answer}`,
      ).toBe(true);
    });
  }
});
