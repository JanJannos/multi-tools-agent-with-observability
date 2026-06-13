import type Redis from "ioredis";
import {
  buildConversationHistory,
  buildLlmRoutingMessages,
  buildSynthesisMessages,
  cacheToolRoute,
  createLogger,
  formatToolCatalog,
  OLLAMA_SYNTHESIZE_NUM_CTX,
  OLLAMA_SYNTHESIZE_NUM_PREDICT,
  OLLAMA_TIMEOUT_MS,
  SYNTHESIS_MAX_OBSERVATION_CHARS,
  TOOL_REQUEST_TIMEOUT_MS,
  resolveAgentViaLlm,
  toTaskResponse,
  type ConversationHistory,
  type ConversationResponse,
  type ILlmClient,
  type ITaskRepository,
  type ITraceRepository,
  type TaskResponse,
  type ToolRegistry,
} from "@observability-agent/core";

const CLOUD_PROVIDERS = new Set(["groq", "anthropic", "openai"]);
const deadlineMsForProvider = (llm: ILlmClient): number =>
  CLOUD_PROVIDERS.has(llm.getProvider()) ? TOOL_REQUEST_TIMEOUT_MS : OLLAMA_TIMEOUT_MS;

const logger = createLogger("agent-service");

interface RunTaskInput {
  task: string;
  previousTaskId?: string;
}

export class AgentService {
  constructor(
    private readonly taskRepo: ITaskRepository,
    private readonly traceRepo: ITraceRepository,
    private readonly registry: ToolRegistry,
    private readonly llm: ILlmClient,
    private readonly redis: Redis,
  ) {}

  private loadConversationHistory = async (
    previousTaskId?: string,
  ): Promise<ConversationHistory> => {
    if (!previousTaskId) return [];

    const chain = await this.taskRepo.findConversationChain(previousTaskId);
    const tracesByTaskId = new Map(
      await Promise.all(
        chain.map(async (turn) => [turn.id, await this.traceRepo.findByTaskId(turn.id)] as const),
      ),
    );

    return buildConversationHistory(chain, tracesByTaskId);
  };

  startTask = async ({ task, previousTaskId }: RunTaskInput): Promise<TaskResponse> => {
    const taskId = await this.taskRepo.create(task, previousTaskId);

    logger.info("task accepted", {
      taskId,
      mode: "llm_tool",
      previousTaskId: previousTaskId ?? null,
      models: this.llm.models.join(","),
      payload: task,
    });

    const deadlineMs = deadlineMsForProvider(this.llm);

    void this.executeTaskWithDeadline(taskId, task, previousTaskId, deadlineMs).catch((error: unknown) => {
      logger.error("background task crashed", {
        taskId,
        message: error instanceof Error ? error.message : "unknown error",
      });
    });

    return {
      task_id: taskId,
      status: "running",
      answer: null,
      latency_ms: null,
      tokens: null,
      trace: [],
      execution_mode: "llm_tool",
      deadline_ms: deadlineMsForProvider(this.llm),
    };
  };

  private executeTaskWithDeadline = async (
    taskId: string,
    task: string,
    previousTaskId: string | undefined,
    deadlineMs: number,
  ): Promise<void> => {
    const started = Date.now();
    const stepTracker = { current: "initializing", stepIndex: 0 };
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout after ${deadlineMs}ms — stuck at: ${stepTracker.current}`)), deadlineMs),
    );
    try {
      await Promise.race([this.executeTask(taskId, task, previousTaskId, stepTracker), timeoutPromise]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Pipeline deadline exceeded";
      await this.traceRepo.save(taskId, {
        stepIndex: stepTracker.stepIndex,
        type: "error",
        reasoning: `Deadline exceeded — pipeline was stuck at: ${stepTracker.current}`,
        result: message,
        durationMs: Date.now() - started,
        timestamp: new Date().toISOString(),
      });
      await this.taskRepo.fail(taskId, message, Date.now() - started);
      logger.error("task deadline exceeded", { taskId, deadlineMs, stuckAt: stepTracker.current });
    }
  };

  private executeTask = async (
    taskId: string,
    task: string,
    previousTaskId?: string,
    stepTracker?: { current: string; stepIndex: number },
  ): Promise<void> => {
    const track = (step: string, idx: number): void => {
      if (stepTracker) { stepTracker.current = step; stepTracker.stepIndex = idx; }
    };
    const started = Date.now();
    let stepIndex = 0;

    try {
      track("loading conversation history", stepIndex);
      const history = await this.loadConversationHistory(previousTaskId);
      const requestAt = Date.now();

      await this.traceRepo.save(taskId, {
        stepIndex: stepIndex++,
        type: "request",
        reasoning: "agent-service accepted POST /task",
        toolArgs: {
          task,
          previous_task_id: previousTaskId ?? null,
          conversation_turns: history.length,
          models: this.llm.models,
          execution_mode: "llm_tool",
        },
        result: taskId,
        durationMs: Date.now() - requestAt,
        timestamp: new Date().toISOString(),
      });

      track("building tool catalog", stepIndex);
      const tools = this.registry.list();
      const llmMessages = buildLlmRoutingMessages(task, tools, history);
      const catalogAt = Date.now();

      await this.traceRepo.save(taskId, {
        stepIndex: stepIndex++,
        type: "tool_catalog",
        reasoning: `Offering ${tools.length} tools to LLM for routing`,
        toolArgs: {
          tools: formatToolCatalog(tools),
          models: this.llm.models,
          conversation_history: history.map((turn) => ({
            prompt: turn.prompt,
            answer: turn.answer,
          })),
          llm_messages: llmMessages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
        },
        result: tools.map((tool) => tool.name).join(", "),
        durationMs: Date.now() - catalogAt,
        timestamp: new Date().toISOString(),
      });

      const routeIdx = stepIndex++;
      track("llm routing", routeIdx);
      await this.traceRepo.save(taskId, {
        stepIndex: routeIdx,
        type: "llm_route",
        reasoning: `⟳ Waiting for LLM to pick a tool (models: ${this.llm.models.join(", ")})`,
        result: null,
        timestamp: new Date().toISOString(),
      });
      const routeAt = Date.now();
      const llmResult = await resolveAgentViaLlm(this.llm, task, tools, history, this.redis);
      await this.traceRepo.replaceStep(taskId, {
        stepIndex: routeIdx,
        type: "llm_route",
        reasoning: llmResult.cached
          ? `LLM ${llmResult.model} (cached) → ${llmResult.route.toolName}`
          : `LLM ${llmResult.model} → ${llmResult.route.toolName}`,
        toolName: llmResult.route.toolName,
        toolArgs: {
          task,
          mode: "tool",
          previous_task_id: previousTaskId ?? null,
          models: this.llm.models,
          prompt_tokens: llmResult.promptTokens,
          completion_tokens: llmResult.completionTokens,
        },
        result: llmResult.llmRaw,
        durationMs: Date.now() - routeAt,
        timestamp: new Date().toISOString(),
      });

      const toolIdx = stepIndex++;
      track(`tool:${llmResult.route.toolName}`, toolIdx);
      await this.traceRepo.save(taskId, {
        stepIndex: toolIdx,
        type: "tool_execute",
        reasoning: `⟳ Executing tool: ${llmResult.route.toolName}`,
        toolName: llmResult.route.toolName,
        toolArgs: llmResult.route.toolArgs,
        result: null,
        timestamp: new Date().toISOString(),
      });
      const toolStarted = Date.now();
      const { output, cached: toolCached, durationMs: toolDurationMs } = await this.registry.execute(
        llmResult.route.toolName,
        llmResult.route.toolArgs,
      );
      await this.traceRepo.replaceStep(taskId, {
        stepIndex: toolIdx,
        type: "tool_execute",
        reasoning: `Executed ${llmResult.route.toolName}`,
        toolName: llmResult.route.toolName,
        toolArgs: llmResult.route.toolArgs,
        result: output,
        cached: toolCached,
        durationMs: toolDurationMs ?? Date.now() - toolStarted,
        timestamp: new Date().toISOString(),
      });

      const synthesisIdx = stepIndex++;
      track("llm synthesis", synthesisIdx);
      await this.traceRepo.save(taskId, {
        stepIndex: synthesisIdx,
        type: "llm_synthesize",
        reasoning: `⟳ Waiting for LLM to synthesize answer from ${llmResult.route.toolName} result`,
        result: null,
        timestamp: new Date().toISOString(),
      });
      const synthesisStarted = Date.now();
      const isCloud = CLOUD_PROVIDERS.has(this.llm.getProvider());
      const observation = (!isCloud && output.length > SYNTHESIS_MAX_OBSERVATION_CHARS)
        ? output.slice(0, SYNTHESIS_MAX_OBSERVATION_CHARS) + "\n…(truncated)"
        : output;
      const synthesisResult = await this.llm.chat(buildSynthesisMessages(task, observation), {
        num_predict: OLLAMA_SYNTHESIZE_NUM_PREDICT,
        num_ctx: OLLAMA_SYNTHESIZE_NUM_CTX,
      });
      const finalAnswer = synthesisResult.message.content.trim();
      const synthesisDurationMs = Date.now() - synthesisStarted;
      const synthesisPromptTokens = synthesisResult.prompt_eval_count ?? 0;
      const synthesisCompletionTokens = synthesisResult.eval_count ?? 0;
      await this.traceRepo.replaceStep(taskId, {
        stepIndex: synthesisIdx,
        type: "llm_synthesize",
        reasoning: `LLM ${synthesisResult.model} synthesized answer from ${llmResult.route.toolName} result`,
        toolArgs: { question: task, observation: output },
        result: finalAnswer,
        durationMs: synthesisDurationMs,
        timestamp: new Date().toISOString(),
      });

      const latencyMs = Date.now() - started;
      const totalPromptTokens = llmResult.promptTokens + synthesisPromptTokens;
      const totalCompletionTokens = llmResult.completionTokens + synthesisCompletionTokens;

      await this.traceRepo.save(taskId, {
        stepIndex: stepIndex++,
        type: "response",
        reasoning: "Returning completed task to client",
        toolArgs: {
          status: "completed",
          latency_ms: latencyMs,
          tokens: { prompt: totalPromptTokens, completion: totalCompletionTokens },
        },
        result: finalAnswer,
        durationMs: latencyMs,
        timestamp: new Date().toISOString(),
      });

      await this.taskRepo.complete(
        taskId,
        finalAnswer,
        latencyMs,
        totalPromptTokens,
        totalCompletionTokens,
      );

      if (!llmResult.cached && llmResult.source === "llm") {
        await cacheToolRoute(this.redis, task, tools, history, llmResult.route, llmResult.model);
      }

      logger.info("task completed", {
        taskId,
        tool: llmResult.route.toolName,
        routeModel: llmResult.model,
        synthesisModel: synthesisResult.model,
        latencyMs,
        routeCached: llmResult.cached,
        conversationTurns: history.length,
      });
    } catch (error) {
      const latencyMs = Date.now() - started;
      const message = error instanceof Error ? error.message : "Agent execution failed";

      await this.traceRepo.save(taskId, {
        stepIndex: stepIndex++,
        type: "error",
        reasoning: "Task failed before completion",
        result: message,
        durationMs: latencyMs,
        timestamp: new Date().toISOString(),
      });

      await this.taskRepo.fail(taskId, message, latencyMs);
      logger.error("task failed", { taskId, message, latencyMs });
    }
  };

  getTasks = async (limit = 50, offset = 0): Promise<import("@observability-agent/core").TaskRecord[]> => {
    return this.taskRepo.findAll(limit, offset);
  };

  getTask = async (taskId: string): Promise<TaskResponse | null> => {
    const task = await this.taskRepo.findById(taskId);
    const trace = await this.traceRepo.findByTaskId(taskId);
    return toTaskResponse(task, trace);
  };

  clearCache = async (): Promise<{ cleared: boolean }> => {
    await this.redis.flushall();
    return { cleared: true };
  };

  getConversation = async (taskId: string): Promise<ConversationResponse | null> => {
    const chain = await this.taskRepo.findConversationChain(taskId);
    if (chain.length === 0) return null;

    const turns = await Promise.all(
      chain.map(async (task) => {
        const trace = await this.traceRepo.findByTaskId(task.id);
        const response = toTaskResponse(task, trace);
        return {
          task_id: task.id,
          prompt: task.prompt,
          answer: task.answer,
          status: task.status,
          trace: response?.trace ?? [],
        };
      }),
    );

    return {
      conversation_id: chain[0].id,
      turns,
    };
  };
}
