import {
  createLogger,
  OLLAMA_REACT_NUM_PREDICT,
  type ILlmClient,
  type ITraceRepository,
} from "@observability-agent/core";
import { parseReAct } from "../ReactParser";
import type { AgentState } from "../../types/agent";

const logger = createLogger("agent-service");

export const createAgentNode = (llm: ILlmClient, traceRepo: ITraceRepository) =>
  async (state: AgentState): Promise<Partial<AgentState>> => {
    const trimmed =
      state.messages.length <= 6
        ? state.messages
        : [state.messages[0], ...state.messages.slice(-5)];
    const stepIndex = state.steps.length;
    const pendingAt = new Date().toISOString();

    await traceRepo.save(state.taskId, {
      stepIndex,
      type: "tool_call",
      reasoning: `LLM thinking (models: ${llm.models.join(" → ")})…`,
      timestamp: pendingAt,
    });

    logger.info("llm call start", { taskId: state.taskId, step: stepIndex });
    const response = await llm.chat(trimmed, { num_predict: OLLAMA_REACT_NUM_PREDICT, num_ctx: 2048 });
    logger.info("llm call done", {
      taskId: state.taskId,
      step: stepIndex,
      model: response.model,
    });
    const parsed = parseReAct(response.message.content);

    // If the LLM returned neither a tool call nor a Final Answer (e.g. conversational
    // message like "thanks"), extract the best direct answer from the raw response so
    // we never loop forever waiting for a routing decision.
    const directAnswer = !parsed.action && !parsed.finalAnswer
      ? (parsed.thought ?? response.message.content.split("\n")[0].trim() ?? "Noted.")
      : null;

    const step = {
      stepIndex,
      type: (parsed.finalAnswer || directAnswer) ? ("final" as const) : ("tool_call" as const),
      reasoning: parsed.thought,
      toolName: parsed.action,
      toolArgs: parsed.actionInput,
      result: parsed.finalAnswer ?? directAnswer ?? null,
      timestamp: new Date().toISOString(),
    };

    await traceRepo.replaceStep(state.taskId, step);

    return {
      messages: [{ role: "assistant" as const, content: response.message.content }],
      steps: [step],
      answer: parsed.finalAnswer ?? directAnswer ?? null,
      promptTokens: state.promptTokens + (response.prompt_eval_count ?? 0),
      completionTokens: state.completionTokens + (response.eval_count ?? 0),
    };
  };
