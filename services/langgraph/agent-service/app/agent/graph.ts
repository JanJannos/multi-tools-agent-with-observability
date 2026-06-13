import { END, START, StateGraph } from "@langchain/langgraph";
import type { ILlmClient, ITraceRepository } from "@observability-agent/core";
import { createAgentNode } from "./nodes/agentNode";
import { createToolNode } from "./nodes/toolNode";
import type { AgentState } from "../types/agent";
import type { ToolRegistry } from "@observability-agent/core";

export const buildAgentGraph = (
  llm: ILlmClient,
  registry: ToolRegistry,
  traceRepo: ITraceRepository,
  maxSteps: number,
) => {
  return new StateGraph<AgentState>({
    channels: {
      taskId: null,
      input: null,
      messages: { reducer: (a, b) => [...a, ...b] },
      steps: { reducer: (a, b) => [...a, ...b] },
      answer: null,
      promptTokens: null,
      completionTokens: null,
    },
  })
    .addNode("agent", createAgentNode(llm, traceRepo))
    .addNode("tools", createToolNode(registry, traceRepo))
    .addEdge(START, "agent")
    .addConditionalEdges("agent", (state) => {
      const last = state.steps.at(-1);
      if (state.steps.length >= maxSteps) return END;
      if (last?.type === "final") return END;
      if (last?.toolName) return "tools";
      // No tool picked and no final answer — stop instead of looping into timeout
      return END;
    })
    .addEdge("tools", "agent")
    .compile();
};
