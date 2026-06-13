export interface ServiceLogContext {
  current: string;
  next: string;
  payload: unknown;
}

type LogLevel = "debug" | "info" | "warn" | "error";

const serializeError = (err: unknown): Record<string, unknown> | undefined => {
  if (!(err instanceof Error)) return undefined;
  return { message: err.message, stack: err.stack, ...(err.cause ? { cause: String(err.cause) } : {}) };
};

const write = (level: LogLevel, service: string, message: string, extra?: Record<string, unknown>): void => {
  const entry: Record<string, unknown> = { level, service, message, ...extra, ts: new Date().toISOString() };
  if (extra?.err) {
    entry.err = serializeError(extra.err) ?? extra.err;
  }
  (level === "error" ? console.error : console.log)(JSON.stringify(entry));
};

export const createLogger = (serviceName: string) => ({
  debug: (message: string, extra?: Record<string, unknown>) => write("debug", serviceName, message, extra),
  info:  (message: string, extra?: Record<string, unknown>) => write("info",  serviceName, message, extra),
  warn:  (message: string, extra?: Record<string, unknown>) => write("warn",  serviceName, message, extra),
  error: (message: string, extra?: Record<string, unknown>) => write("error", serviceName, message, extra),
  hop: (from: string, to: string, context: ServiceLogContext) => {
    console.log(
      JSON.stringify({
        level: "hop",
        service: serviceName,
        from,
        to,
        current: context.current,
        next: context.next,
        payload: context.payload,
        ts: new Date().toISOString(),
      }),
    );
  },
});
