import { toolsCfg, str } from "../framework/globalConfig";
import { TOOL_REQUEST_TIMEOUT_MS } from "../llm/constants";
import { type ToolDefinition, readCacheTtl } from "./BaseTool";
import { isInvalidCalculatorExpression, normalizeExpression } from "./mathExpression";

const calcCfg = (toolsCfg.calculator as Record<string, unknown>) ?? {};

export const MATHJS_API_URL = str(calcCfg, "apiUrl", "https://api.mathjs.org/v4/");

interface MathJsApiResponse {
  result: string | null;
  error: string | null;
}

export const createCalculatorTool = (apiUrl = MATHJS_API_URL): ToolDefinition => ({
  name: "calculator",
  description:
    "Evaluate mathematical expressions via the free api.mathjs.org service. Use pow(base, exp) or ^ for powers.",
  parameters: '{ "expression": "string — math expression e.g. 144 * 33 or 2^10" }',
  cacheTtlSec: readCacheTtl("calculator", null),
  execute: async ({ expression }) => {
    if (isInvalidCalculatorExpression(expression)) {
      throw new Error(`Invalid calculator expression: ${String(expression)}`);
    }
    const expr = normalizeExpression(String(expression));
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expr }),
      signal: AbortSignal.timeout(TOOL_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Calculator API failed: ${res.status}`);
    }

    const data = (await res.json()) as MathJsApiResponse;
    if (data.error || data.result === null || isInvalidCalculatorExpression(data.result)) {
      throw new Error(data.error ?? `Calculator could not evaluate: ${expr}`);
    }

    return data.result;
  },
});

export const calculatorTool = createCalculatorTool();
