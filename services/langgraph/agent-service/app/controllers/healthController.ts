import type { Request, Response, NextFunction } from "express";
import {
  buildHealthResponse,
  checkPostgres,
  checkRedis,
  type ILlmClient,
} from "@observability-agent/core";

interface HealthDeps {
  llm: ILlmClient;
  postgresUrl: string;
  redisUrl: string;
  startedAt: number;
}

export const createHealthController = (deps: HealthDeps) => ({
  getHealth: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [ollama, postgres, redis] = await Promise.all([
        deps.llm.checkHealth(),
        checkPostgres(deps.postgresUrl),
        checkRedis(deps.redisUrl),
      ]);

      const health = buildHealthResponse({
        services: { ollama, postgres, redis, "agent-service": "reachable" },
        model: deps.llm.getPrimaryModel(),
        models: [...deps.llm.models],
        startedAt: deps.startedAt,
      });
      res.status(health.status === "ok" ? 200 : 503).json({
        ...health,
        provider: deps.llm.getProvider(),
      });
    } catch (error) {
      next(error);
    }
  },
});
