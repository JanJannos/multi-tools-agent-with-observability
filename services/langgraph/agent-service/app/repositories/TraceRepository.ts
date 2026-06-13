import type { DataSource } from "typeorm";
import type { ITraceRepository, TraceStep } from "@observability-agent/core";
import { AgentTraceStepEntity } from "../entities/AgentTraceStep.entity";

const toTraceStep = (entity: AgentTraceStepEntity): TraceStep => ({
  stepIndex: entity.stepIndex,
  type: entity.type,
  reasoning: entity.reasoning ?? undefined,
  toolName: entity.toolName ?? undefined,
  toolArgs: entity.toolArgs ?? undefined,
  result: entity.toolResult,
  cached: entity.cached,
  durationMs: entity.durationMs ?? undefined,
  timestamp: entity.timestamp.toISOString(),
});

export class TraceRepository implements ITraceRepository {
  constructor(private readonly dataSource: DataSource) {}

  save = async (taskId: string, step: TraceStep): Promise<void> => {
    const repo = this.dataSource.getRepository(AgentTraceStepEntity);
    await repo.save(
      repo.create({
        taskId,
        stepIndex: step.stepIndex,
        type: step.type,
        reasoning: step.reasoning ?? null,
        toolName: step.toolName ?? null,
        toolArgs: step.toolArgs ?? null,
        toolResult: step.result ?? null,
        cached: step.cached ?? false,
        durationMs: step.durationMs ?? null,
        timestamp: step.timestamp ? new Date(step.timestamp) : new Date(),
      }),
    );
  };

  replaceStep = async (taskId: string, step: TraceStep): Promise<void> => {
    const repo = this.dataSource.getRepository(AgentTraceStepEntity);
    await repo.delete({ taskId, stepIndex: step.stepIndex });
    await this.save(taskId, step);
  };

  updateToolResult = async (
    taskId: string,
    stepIndex: number,
    result: string,
    cached: boolean,
    durationMs: number,
  ): Promise<void> => {
    const repo = this.dataSource.getRepository(AgentTraceStepEntity);
    await repo.update({ taskId, stepIndex }, { toolResult: result, cached, durationMs });
  };

  findByTaskId = async (taskId: string): Promise<TraceStep[]> => {
    const repo = this.dataSource.getRepository(AgentTraceStepEntity);
    const rows = await repo.find({
      where: { taskId },
      order: { stepIndex: "ASC" },
    });
    return rows.map(toTraceStep);
  };
}
