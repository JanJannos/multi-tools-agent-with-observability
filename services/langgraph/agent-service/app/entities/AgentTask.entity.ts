import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";
import type { TaskStatus } from "@observability-agent/core";

@Entity("agent_tasks")
export class AgentTaskEntity {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column("text")
  prompt!: string;

  @Column("uuid", { name: "previous_task_id", nullable: true })
  previousTaskId!: string | null;

  @Column("text", { default: "running" })
  status!: TaskStatus;

  @Column("text", { nullable: true })
  answer!: string | null;

  @Column("text", { nullable: true })
  error!: string | null;

  @Column("integer", { name: "latency_ms", nullable: true })
  latencyMs!: number | null;

  @Column("integer", { name: "prompt_tokens", nullable: true })
  promptTokens!: number | null;

  @Column("integer", { name: "completion_tokens", nullable: true })
  completionTokens!: number | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @Column("timestamptz", { name: "completed_at", nullable: true })
  completedAt!: Date | null;
}
