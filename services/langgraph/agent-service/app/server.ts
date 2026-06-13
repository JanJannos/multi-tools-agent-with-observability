import "reflect-metadata";
import {
  BaseApp,
  createDefaultToolRegistry,
  createErrorHandler,
  createHealthRoutes,
  createLogger,
  createServiceConfig,
  createTaskRoutes,
  createLlmClient,
  getRedisClient,
  initDataSource,
  primeLlmToolRouting,
  seedSqliteCatalog,
} from "@observability-agent/core";
import { createHealthController } from "./controllers/healthController";
import { createTaskController } from "./controllers/taskController";
import { AgentTaskEntity } from "./entities/AgentTask.entity";
import { AgentTraceStepEntity } from "./entities/AgentTraceStep.entity";
import { TaskRepository } from "./repositories/TaskRepository";
import { TraceRepository } from "./repositories/TraceRepository";
import { AgentService } from "./services/AgentService";

const startedAt = Date.now();
const config = createServiceConfig(import.meta.url);
const logger = createLogger("agent-service");

const bootstrap = async (): Promise<void> => {
  const postgresUrl = String(config.postgresUrl);
  const redisUrl = String(config.redisUrl);
  const sqlitePath = String(config.sqlitePath);
  const llm = createLlmClient(config);

  seedSqliteCatalog(sqlitePath);

  const dataSource = await initDataSource([AgentTaskEntity, AgentTraceStepEntity], postgresUrl);
  const redis = getRedisClient(redisUrl);
const taskRepo = new TaskRepository(dataSource);
  const traceRepo = new TraceRepository(dataSource);
  const registry = createDefaultToolRegistry(redis, { sqlitePath });

  logger.info("priming LLM tool-routing path", { model: llm.getPrimaryModel() });
  try {
    await primeLlmToolRouting(llm, registry.list());
  } catch (err) {
    logger.warn("LLM priming failed (non-fatal) — first request will be slower", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const agentService = new AgentService(taskRepo, traceRepo, registry, llm, redis);

  const taskController = createTaskController(agentService);
  const healthController = createHealthController({
    llm,
    postgresUrl,
    redisUrl,
    startedAt,
  });

  class AgentApp extends BaseApp {
    configure = (): void => {
      this.use("/", createTaskRoutes(taskController));
      this.use("/", createHealthRoutes(healthController));
      this.setErrorHandler(createErrorHandler({ validateWithZod: true }));
    };
  }

  const port = Number(config.port);
  const app = new AgentApp();
  const server = app.listen(port, () => {
    logger.info("agent-service listening", {
      port,
      model: llm.getPrimaryModel(),
      current: "boot",
      next: "await-requests",
    });
  });

  let isShuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info("graceful shutdown initiated", { signal, current: "shutdown", next: "cleanup" });

    const shutdownTimeoutMs = Number(config.shutdownTimeoutMs);
    const timeout = setTimeout(() => {
      logger.error("shutdown timeout exceeded, forcing exit");
      process.exit(1);
    }, shutdownTimeoutMs);

    try {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      logger.info("http server closed");
      await redis.quit();
      logger.info("redis closed");
      await dataSource.destroy();
      logger.info("postgres closed");
      clearTimeout(timeout);
      process.exit(0);
    } catch (err) {
      logger.error("error during shutdown", { err: err instanceof Error ? err.message : String(err) });
      clearTimeout(timeout);
      process.exit(1);
    }
  };

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => void shutdown(signal));
  }
};

bootstrap().catch((error: unknown) => {
  logger.error("agent-service failed to start", {
    message: error instanceof Error ? error.message : "unknown error",
  });
  process.exit(1);
});
