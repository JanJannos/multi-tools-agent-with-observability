import type { HealthStatus } from "../types";

export const buildHealthResponse = (params: {
  services: Record<string, string>;
  model: string;
  models: string[];
  startedAt: number;
  exemptFromDegraded?: string[];
}): HealthStatus => {
  const exempt = new Set(params.exemptFromDegraded ?? []);
  const degraded = Object.entries(params.services)
    .filter(([name]) => !exempt.has(name))
    .some(([, status]) => status !== "reachable");

  return {
    status: degraded ? "degraded" : "ok",
    services: params.services,
    model: params.model,
    models: params.models,
    uptime_seconds: Math.floor((Date.now() - params.startedAt) / 1000),
  };
};
