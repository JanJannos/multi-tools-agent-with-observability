import type { DataSource } from "typeorm";
import type { ITaskRepository, TaskRecord } from "@observability-agent/core";
import { AgentTaskEntity } from "../entities/AgentTask.entity";

const toRecord = (entity: AgentTaskEntity): TaskRecord => ({
  id: entity.id,
  prompt: entity.prompt,
  status: entity.status,
  answer: entity.answer,
  error: entity.error,
  latencyMs: entity.latencyMs,
  promptTokens: entity.promptTokens,
  completionTokens: entity.completionTokens,
  createdAt: entity.createdAt.toISOString(),
  completedAt: entity.completedAt?.toISOString() ?? null,
  previousTaskId: entity.previousTaskId ?? null,
});

export class TaskRepository implements ITaskRepository {
  constructor(private readonly dataSource: DataSource) {}

  create = async (prompt: string, previousTaskId?: string): Promise<string> => {
    const repo = this.dataSource.getRepository(AgentTaskEntity);
    const saved = await repo.save(
      repo.create({ prompt, previousTaskId: previousTaskId ?? null }),
    );
    return saved.id;
  };

  findConversationChain = async (taskId: string): Promise<TaskRecord[]> => {
    const chain: TaskRecord[] = [];
    let currentId: string | null = taskId;

    while (currentId) {
      const task = await this.findById(currentId);
      if (!task) break;
      chain.unshift(task);
      currentId = task.previousTaskId;
    }

    return chain;
  };

  findAll = async (limit: number, offset: number): Promise<TaskRecord[]> => {
    const repo = this.dataSource.getRepository(AgentTaskEntity);
    const entities = await repo.find({
      order: { createdAt: "DESC" },
      take: limit,
      skip: offset,
    });
    return entities.map(toRecord);
  };

  findById = async (taskId: string): Promise<TaskRecord | null> => {
    const repo = this.dataSource.getRepository(AgentTaskEntity);
    const entity = await repo.findOne({ where: { id: taskId } });
    return entity ? toRecord(entity) : null;
  };

  complete = async (
    taskId: string,
    answer: string,
    latencyMs: number,
    promptTokens: number,
    completionTokens: number,
  ): Promise<void> => {
    const repo = this.dataSource.getRepository(AgentTaskEntity);
    await repo.update(taskId, {
      status: "completed",
      answer,
      latencyMs,
      promptTokens,
      completionTokens,
      completedAt: new Date(),
    });
  };

  fail = async (taskId: string, error: string, latencyMs: number): Promise<void> => {
    const repo = this.dataSource.getRepository(AgentTaskEntity);
    await repo.update(taskId, {
      status: "failed",
      error,
      latencyMs,
      completedAt: new Date(),
    });
  };
}
