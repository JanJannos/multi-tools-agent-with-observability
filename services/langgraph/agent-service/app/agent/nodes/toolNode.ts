import type { ITraceRepository } from "@observability-agent/core";
import type { AgentState } from "../../types/agent";
import type { ToolRegistry } from "@observability-agent/core";

export const createToolNode = (registry: ToolRegistry, traceRepo: ITraceRepository) =>
  async (state: AgentState): Promise<Partial<AgentState>> => {
    const lastStep = state.steps.at(-1);
    if (!lastStep?.toolName) {
      return {
        messages: [{ role: "user" as const, content: "Observation: No valid tool was selected. Try again." }],
      };
    }

    try {
      const { output, cached, durationMs } = await registry.execute(lastStep.toolName, lastStep.toolArgs ?? {});
      lastStep.result = output;
      lastStep.cached = cached;
      lastStep.durationMs = durationMs;
      await traceRepo.updateToolResult(state.taskId, lastStep.stepIndex, output, cached, durationMs);

      return {
        messages: [{ role: "user" as const, content: `Observation: ${output}` }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Tool execution failed";
      return {
        messages: [{ role: "user" as const, content: `Observation: Error — ${message}` }],
      };
    }
  };
