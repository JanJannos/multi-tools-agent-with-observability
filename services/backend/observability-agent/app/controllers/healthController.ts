import type { Request, Response, NextFunction } from "express";
import {
  buildHealthResponse,
  checkOllamaModelsUp,
  checkPostgres,
  checkRedis,
} from "@observability-agent/core";

interface HealthDeps {
  agentServiceUrl: string;
  ollamaBaseUrl: string;
  postgresUrl: string;
  redisUrl: string;
  model: string;
  models: string[];
  startedAt: number;
}

interface AgentHealth { model?: string; models?: string[]; provider?: string; }

const fetchAgentHealth = async (url: string): Promise<{ status: "reachable" | "unreachable"; model?: string; models?: string[]; provider?: string }> => {
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(4_000) });
    if (!res.ok) return { status: "unreachable" };
    const data = await res.json() as AgentHealth;
    return { status: "reachable", model: data.model, models: data.models, provider: data.provider };
  } catch {
    return { status: "unreachable" };
  }
};

export const createHealthController = (deps: HealthDeps) => ({
  getHealth: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [ollama, postgres, redis, agent] = await Promise.all([
        checkOllamaModelsUp(deps.ollamaBaseUrl, deps.models),
        checkPostgres(deps.postgresUrl),
        checkRedis(deps.redisUrl),
        fetchAgentHealth(deps.agentServiceUrl),
      ]);

      const health = buildHealthResponse({
        services: {
          ollama,
          postgres,
          redis,
          "agent-service": agent.status,
          "observability-agent-service": "reachable",
        },
        model: agent.model ?? deps.model,
        models: agent.models ?? deps.models,
        startedAt: deps.startedAt,
        exemptFromDegraded: ["observability-agent-service"],
      });
      res.status(health.status === "ok" ? 200 : 503).json({
        ...health,
        provider: agent.provider ?? "local",
      });
    } catch (error) {
      next(error);
    }
  },
});
