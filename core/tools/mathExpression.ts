const INVALID_CALCULATOR_RESULTS = new Set(["undefined", "null", "nan", ""]);

export const isInvalidCalculatorExpression = (expression: unknown): boolean => {
  const normalized = String(expression ?? "").trim().toLowerCase();
  return INVALID_CALCULATOR_RESULTS.has(normalized);
};

export const normalizeExpression = (raw: string): string =>
  String(raw)
    .trim()
    .replace(/(\d+(?:\.\d+)?)\^(\d+(?:\.\d+)?)/g, "pow($1, $2)");
