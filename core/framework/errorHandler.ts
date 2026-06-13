import type { NextFunction, Request, Response } from "express";

const isZodError = (err: unknown): err is Error & { flatten: () => unknown } =>
  err instanceof Error &&
  err.name === "ZodError" &&
  typeof (err as { flatten?: unknown }).flatten === "function";

export const createErrorHandler = (options?: { validateWithZod?: boolean }) => {
  return (err: Error, _req: Request, res: Response, _next: NextFunction): void => {
    if (options?.validateWithZod && isZodError(err)) {
      res.status(400).json({ error: "Invalid request", details: err.flatten() });
      return;
    }
    res.status(500).json({ error: err.message || "Internal server error" });
  };
};
