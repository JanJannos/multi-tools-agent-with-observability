import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
import type { TraceStepType } from "@observability-agent/core";

@Entity("agent_trace_steps")
export class AgentTraceStepEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column("uuid", { name: "task_id" })
  taskId!: string;

  @Column("integer", { name: "step_index" })
  stepIndex!: number;

  @Column("text")
  type!: TraceStepType;

  @Column("text", { nullable: true })
  reasoning!: string | null;

  @Column("text", { name: "tool_name", nullable: true })
  toolName!: string | null;

  @Column("jsonb", { name: "tool_args", nullable: true })
  toolArgs!: Record<string, unknown> | null;

  @Column("text", { name: "tool_result", nullable: true })
  toolResult!: string | null;

  @Column("boolean", { default: false })
  cached!: boolean;

  @Column("integer", { name: "duration_ms", nullable: true })
  durationMs!: number | null;

  @Column("timestamptz", { default: () => "NOW()" })
  timestamp!: Date;
}
