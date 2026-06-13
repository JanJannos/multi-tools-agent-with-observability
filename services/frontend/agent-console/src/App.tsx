import { useCallback, useEffect, useRef, useState } from "react";

import { useTheme, getUiConfig, HubBackBtn, ThemeToggleBtn } from "@observability-agent/frontend-core";
import {
  createTaskApiClient,
  TRACE_PIPELINE_HINT,
  type ApiTraceItem,
  type ConversationResponse,
  type TaskResponse,
} from "@observability-agent/core/client";
import { TOOL_EXAMPLES } from "./examples";

const taskClient = createTaskApiClient({ deadlineMs: getUiConfig().taskDeadlineMs });

const CopyIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" strokeWidth="2" />
  </svg>
);

const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const STEP_TYPE_LABELS: Record<string, string> = {
  request:      "RECEIVED",
  tool_catalog: "TOOLS",
  llm_route:    "DECISION",
  tool_execute: "EXECUTE",
  tool_call:    "TOOL CALL",
  response:     "ANSWER",
  final:        "DONE",
  error:        "ERROR",
};

const serializeTrace = (conv: ConversationResponse): string =>
  conv.turns
    .map((turn, i) => {
      const steps = turn.trace
        .map((s) => {
          const label = STEP_TYPE_LABELS[s.type] ?? s.type.toUpperCase();
          const tool = s.tool ? ` [${s.tool}]` : "";
          const dur = s.duration_ms != null ? ` ${s.duration_ms}ms` : "";
          const cached = s.cached ? " ↺cached" : "";
          const inp = s.input ?? s.args;
          const out = s.output ?? s.result ?? "";
          const inpObj = inp != null && typeof inp === "object" && !Array.isArray(inp)
            ? (inp as Record<string, unknown>) : null;

          let detail = "";
          if (s.type === "request" && inpObj?.task) detail = `"${inpObj.task}"`;
          else if (s.type === "tool_catalog") detail = String(out || "");
          else if (s.type === "llm_route") {
            detail = `→ ${s.tool ?? ""}`;
          } else if (s.type === "tool_execute" || s.type === "tool_call") {
            const toolName = s.tool ?? "";
            let args = "";
            if (inpObj) {
              if (toolName === "calculator") args = String(inpObj.expression ?? "");
              else if (toolName === "weather") args = String(inpObj.city ?? "");
              else if (toolName === "web_search") args = String(inpObj.query ?? "");
              else if (toolName === "unit_converter") args = `${inpObj.value} ${inpObj.from} → ${inpObj.to}`;
              else if (toolName === "database_query") args = String(inpObj.sql ?? "");
            }
            detail = args ? `${args} → ${out}` : String(out);
          } else if (out) {
            detail = String(out);
          }

          return `  [${s.step + 1}] ${label}${tool}${dur}${cached}${detail ? `  ${detail}` : ""}`;
        })
        .join("\n");

      return `Turn ${i + 1}: "${turn.prompt}"\n${steps}${turn.answer ? `\n  Answer: ${turn.answer}` : ""}`;
    })
    .join("\n\n");

const str = (v: unknown): string => (v == null ? "" : String(v).trim());

const asObj = (v: unknown): Record<string, unknown> | null =>
  v != null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const humanArgs = (tool: string, args: Record<string, unknown>): string => {
  switch (tool) {
    case "calculator":    return str(args.expression) || "—";
    case "weather":       return str(args.city) || "—";
    case "web_search":    return str(args.query) || "—";
    case "unit_converter":
      return `${str(args.value)} ${str(args.from)} → ${str(args.to)}`;
    case "database_query":
      return str(args.sql) || "—";
    default:
      return Object.entries(args)
        .map(([k, v]) => `${k}: ${str(v)}`)
        .join(" · ") || "—";
  }
};

const StepDetail = ({ step }: { step: ApiTraceItem }) => {
  const input = step.input ?? step.args;
  const output = step.output ?? step.result;
  const inputObj = asObj(input);

  switch (step.type) {
    case "request": {
      const task = inputObj?.task ?? (typeof input === "string" ? input : null);
      return task ? <p className="trace-line">"{str(task)}"</p> : null;
    }

    case "tool_catalog": {
      const tools = str(output);
      const count = str(inputObj?.tools ? (inputObj.tools as unknown[]).length : null);
      return (
        <p className="trace-line">
          {count ? `${count} tools available — ` : ""}
          {tools || "resolving…"}
        </p>
      );
    }

    case "llm_route": {
      const mode = str(inputObj?.mode);
      const tokens = asObj(inputObj?.tokens) ?? {
        prompt: inputObj?.prompt_tokens,
        completion: inputObj?.completion_tokens,
      };
      const promptTok = str(tokens.prompt || tokens.prompt_tokens);
      const completeTok = str(tokens.completion || tokens.completion_tokens);
      const tokStr = promptTok ? `${promptTok}↑ ${completeTok}↓ tokens` : null;
      const toolPick = step.tool ?? str(inputObj?.tool);
      return (
        <>
          {toolPick && (
            <p className="trace-line">
              → <span className="tool-name">{toolPick.toUpperCase()}</span>
            </p>
          )}
          {tokStr && <p className="trace-meta">{tokStr}</p>}
        </>
      );
    }

    case "tool_execute":
    case "tool_call": {
      const toolName = step.tool ?? str(inputObj?.tool);
      const args = (inputObj && toolName) ? humanArgs(toolName, inputObj) : null;
      const resultText = str(output);
      return (
        <>
          {args && <p className="trace-line">{args}</p>}
          {resultText && (
            <p className="trace-value">
              {step.cached ? "↺ " : ""}
              {resultText}
            </p>
          )}
        </>
      );
    }

    case "response":
    case "final": {
      const answer = str(output);
      if (!answer) return null;
      return <p className="trace-value">{answer}</p>;
    }

    case "error": {
      const msg = str(output) || str(input);
      return msg ? <p className="trace-error">{msg}</p> : null;
    }

    default:
      return str(output) ? <p className="trace-line">{str(output)}</p> : null;
  }
};

const TraceSteps = ({ trace }: { trace: ApiTraceItem[] }) => (
  <div className="trace-timeline">
    {trace.map((step) => {
      const label = STEP_TYPE_LABELS[step.type] ?? step.type.toUpperCase();
      return (
        <div key={step.step} className={`trace-step ${step.type}`}>
          <div className="step-num">{step.step + 1}</div>
          <div className="step-body">
            <div className="step-header">
              <span className="step-type">{label}</span>
              {step.tool && <span className="tool-name">{step.tool}</span>}
              {step.duration_ms !== undefined && (
                <span className="dur">{step.duration_ms}ms</span>
              )}
              {step.cached && <span className="cache-tag">↺ cached</span>}
            </div>
            <StepDetail step={step} />
          </div>
        </div>
      );
    })}
  </div>
);

export const App = () => {
  const { theme, toggle: toggleTheme } = useTheme();
  const [newPrompt, setNewPrompt] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TaskResponse | null>(null);
  const [conversation, setConversation] = useState<ConversationResponse | null>(null);
  const [conversationHeadId, setConversationHeadId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedTool, setSelectedTool] = useState(TOOL_EXAMPLES[0].id);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [executionMode, setExecutionMode] = useState<"llm_tool" | null>(null);
  const [copiedExample, setCopiedExample] = useState<string | null>(null);
  const [collapsedTurns, setCollapsedTurns] = useState<Set<string>>(new Set());
  const [activeModel, setActiveModel] = useState<{ model: string; provider: string } | null>(null);

  useEffect(() => {
    void taskClient.fetchHealth().then((h) => { if (h) setActiveModel(h); });
  }, []);

  const toggleTurn = useCallback((taskId: string) => {
    setCollapsedTurns((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId); else next.add(taskId);
      return next;
    });
  }, []);

  const [traceCopied, setTraceCopied] = useState(false);
  const [followUpCopied, setFollowUpCopied] = useState(false);
  const [cacheCleared, setCacheCleared] = useState(false);

  const [pipelineHeight, setPipelineHeight] = useState(210);
  const newPromptRef = useRef<HTMLInputElement>(null);
  const followUpRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const dragStartY = useRef(0);
  const dragStartH = useRef(0);

  const onResizeDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragStartY.current = e.clientY;
    dragStartH.current = pipelineHeight;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "row-resize";

    const onMove = (ev: MouseEvent) => {
      const delta = dragStartY.current - ev.clientY;
      setPipelineHeight(Math.min(Math.max(dragStartH.current + delta, 80), 560));
    };
    const onUp = () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [pipelineHeight]);

  const activeTool = TOOL_EXAMPLES.find((t) => t.id === selectedTool) ?? TOOL_EXAMPLES[0];

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (conversationHeadId && followUpRef.current) {
          followUpRef.current.focus();
        } else {
          newPromptRef.current?.focus();
        }
      }
      if (e.key === "Escape" && !loading) {
        newPromptRef.current?.blur();
        followUpRef.current?.blur();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [conversationHeadId, loading]);

  const copyExample = useCallback(async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedExample(text);
      window.setTimeout(() => {
        setCopiedExample((current) => (current === text ? null : current));
      }, 1500);
    } catch {
      setError("Could not copy to clipboard");
    }
  }, []);

  const copyTrace = useCallback(async (): Promise<void> => {
    if (!conversation) return;
    try {
      await navigator.clipboard.writeText(serializeTrace(conversation));
      setTraceCopied(true);
      window.setTimeout(() => setTraceCopied(false), 1500);
    } catch { /* ignore */ }
  }, [conversation]);

  const copyFollowUp = useCallback(async (): Promise<void> => {
    if (!followUp.trim()) return;
    try {
      await navigator.clipboard.writeText(followUp);
      setFollowUpCopied(true);
      window.setTimeout(() => setFollowUpCopied(false), 1500);
    } catch { /* ignore */ }
  }, [followUp]);

  const resetConversation = useCallback((): void => {
    setConversation(null);
    setConversationHeadId(null);
    setResult(null);
    setFollowUp("");
    setError(null);
    setExecutionMode(null);
    setCollapsedTurns(new Set());
  }, []);

  const refreshConversation = useCallback(async (taskId: string): Promise<void> => {
    const data = await taskClient.fetchConversation(taskId);
    setConversation(data);
    setConversationHeadId(taskId);
    setCollapsedTurns(new Set(data.turns.slice(0, -1).map((t) => t.task_id)));
  }, []);

  const abort = useCallback((): void => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setError("Aborted");
  }, []);

  const runPrompt = useCallback(async (prompt: string, previousTaskId?: string): Promise<void> => {
    if (!prompt.trim()) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setElapsedSec(0);
    const started = Date.now();
    const tick = window.setInterval(() => setElapsedSec(Math.floor((Date.now() - started) / 1000)), 1000);

    let submittedTaskId: string | null = null;
    try {
      const data = await taskClient.submitTask(prompt, previousTaskId);
      submittedTaskId = data.task_id;
      setExecutionMode(data.execution_mode ?? null);
      setResult(data);

      const final =
        data.status === "running"
          ? await taskClient.pollTask(data.task_id, setResult, controller.signal, data.deadline_ms)
          : data;

      setResult(final);
      if (final.status === "failed") throw new Error(final.error ?? "Task failed");

      await refreshConversation(final.task_id);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const message = err instanceof Error ? err.message : "Unknown error";
      setError(message);
      if (submittedTaskId) {
        try { await refreshConversation(submittedTaskId); } catch { /* trace best-effort */ }
      }
    } finally {
      clearInterval(tick);
      setLoading(false);
      abortControllerRef.current = null;
    }
  }, [refreshConversation]);

  const startNewConversation = useCallback(async (prompt: string): Promise<void> => {
    resetConversation();
    setNewPrompt(prompt);
    await runPrompt(prompt);
  }, [resetConversation, runPrompt]);

  const sendFollowUp = useCallback(async (): Promise<void> => {
    if (!followUp.trim() || !conversationHeadId) return;
    const prompt = followUp;
    setFollowUp("");
    await runPrompt(prompt, conversationHeadId);
  }, [followUp, conversationHeadId, runPrompt]);

  const latestAnswer = conversation?.turns.at(-1)?.answer ?? result?.answer ?? null;
  const statusLabel = loading ? `RUNNING ${elapsedSec}s` : (result?.status?.toUpperCase() ?? "IDLE");
  const turnCount = conversation?.turns.length ?? 0;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <h1>⬡ Observability Agent</h1>
        <div className="top-bar-right">
          {conversationHeadId && (
            <span className="meta-item" style={{ fontSize: "0.58rem" }}>⌘K to focus</span>
          )}
          {activeModel && (
            <span className="model-pill" title={`Provider: ${activeModel.provider}`}>
              {activeModel.provider.toUpperCase()} · {activeModel.model}
            </span>
          )}
          <span className="api-pill">{taskClient.baseUrl}</span>
          <button
            type="button"
            className={`clear-cache-btn${cacheCleared ? " cleared" : ""}`}
            onClick={() => {
              void taskClient.clearCache().then(() => {
                setCacheCleared(true);
                window.setTimeout(() => setCacheCleared(false), 1500);
              });
            }}
            title="Flush Redis route cache"
          >
            {cacheCleared ? "✓ cleared" : "⌫ cache"}
          </button>
          <HubBackBtn />
          <ThemeToggleBtn theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <div className="main-split">
        <aside className="input-panel">
          <div className="tool-tabs">
            {TOOL_EXAMPLES.map((tool) => (
              <button
                key={tool.id}
                type="button"
                className={`tool-tab ${selectedTool === tool.id ? "active" : ""}`}
                onClick={() => setSelectedTool(tool.id)}
              >
                <span>{tool.icon}</span>
                <span>{tool.name}</span>
              </button>
            ))}
          </div>

          <p className="tool-desc">{activeTool.description}</p>
          <p className="panel-hint">Click example to run · ⌘Enter to submit</p>

          <div className="examples-grid">
            {activeTool.examples.map((example) => (
              <div key={example} className="example-card">
                <button
                  type="button"
                  className="example-btn"
                  disabled={loading}
                  onClick={() => void startNewConversation(example)}
                  title={example}
                >
                  <span className="example-text">{example}</span>
                </button>
                <button
                  type="button"
                  className={`example-copy-btn ${copiedExample === example ? "copied" : ""}`}
                  disabled={loading}
                  onClick={() => void copyExample(example)}
                  title={copiedExample === example ? "Copied!" : "Copy"}
                  aria-label="Copy question to clipboard"
                >
                  {copiedExample === example ? <CheckIcon /> : <CopyIcon />}
                </button>
              </div>
            ))}
          </div>

          <div className="composer">
            <input
              ref={newPromptRef}
              type="text"
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || (e.metaKey && e.key === "Enter")) && !loading && newPrompt.trim()) {
                  void startNewConversation(newPrompt);
                }
              }}
              placeholder="New conversation…"
              disabled={loading}
            />
            <button
              type="button"
              className="run-btn"
              onClick={() => void startNewConversation(newPrompt)}
              disabled={loading || !newPrompt.trim()}
            >
              {loading ? "…" : "RUN"}
            </button>
          </div>
        </aside>

        <main className="output-panel">
          {/* ── Status bar ── */}
          <div className="output-header">
            <span className={`badge ${loading ? "running" : (result?.status ?? "idle")}`}>
              {statusLabel}
            </span>
            {loading && (
              <button type="button" className="abort-btn" onClick={abort} title="Cancel task">
                ✕ ABORT
              </button>
            )}
            {turnCount > 0 && (
              <span className="meta-item">{turnCount} turn{turnCount === 1 ? "" : "s"}</span>
            )}
            {result?.latency_ms != null && (
              <span className="meta-item">{result.latency_ms}ms</span>
            )}
            {executionMode && <span className="meta-item mode">llm→tool</span>}
            {conversationHeadId && (
              <button type="button" className="reset-convo-btn" onClick={resetConversation} disabled={loading}>
                ✕ end session
              </button>
            )}
          </div>

          {error && <div className="error-banner">⚠ {error}</div>}

          {/* ── Conversation zone (scrollable + pinned follow-up bar) ── */}
          <div className="conv-zone">
            <div className="conv-zone__scroll">
              {conversation && conversation.turns.length > 0 && (
                <div className="conversation-thread">
                  {conversation.turns.map((turn, index) => {
                    const collapsed = collapsedTurns.has(turn.task_id);
                    return (
                      <div key={turn.task_id} className="conversation-turn">
                        <button type="button" className="turn-header accordion-header" onClick={() => toggleTurn(turn.task_id)}>
                          <span className="accordion-arrow">{collapsed ? "▶" : "▼"}</span>
                          <span className="turn-label">turn {index + 1}</span>
                          <span className="turn-prompt-preview">{turn.prompt}</span>
                          <span className="turn-id">{turn.task_id.slice(0, 8)}</span>
                        </button>
                        {!collapsed && (
                          <>
                            <div className="turn-bubble user-bubble">
                              <span className="bubble-label">you</span>
                              <p>{turn.prompt}</p>
                            </div>
                            {turn.answer && (
                              <div className="turn-bubble agent-bubble">
                                <span className="bubble-label">agent</span>
                                <p>{turn.answer}</p>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className={`answer-box ${loading ? "loading" : ""} ${latestAnswer ? "has-answer" : ""}`}>
                {loading && <div className="spinner" />}
                <p className="answer">
                  {error
                    ? "—"
                    : latestAnswer
                      ? latestAnswer
                      : loading
                        ? `Executing pipeline… ${elapsedSec}s`
                        : "Select an example or type a query to start"}
                </p>
              </div>
            </div>

            {/* Pinned follow-up bar — always at the bottom of conv zone */}
            {conversationHeadId && (
              <div className="followup-bar">
                <span className="followup-bar__hint">↩ follow-up</span>
                <input
                  ref={followUpRef}
                  type="text"
                  className="followup-bar__input"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !loading && followUp.trim()) void sendFollowUp();
                  }}
                  placeholder="Continue this conversation… (Enter to send)"
                  disabled={loading}
                />
                <button
                  type="button"
                  className={`icon-copy-btn ${followUpCopied ? "copied" : ""}`}
                  onClick={() => void copyFollowUp()}
                  disabled={!followUp.trim()}
                  title={followUpCopied ? "Copied!" : "Copy"}
                  aria-label="Copy follow-up input"
                >
                  {followUpCopied ? <CheckIcon /> : <CopyIcon />}
                </button>
                <button
                  type="button"
                  className="run-btn followup-send-btn"
                  onClick={() => void sendFollowUp()}
                  disabled={loading || !followUp.trim()}
                >
                  {loading ? "…" : "SEND"}
                </button>
              </div>
            )}
          </div>

          {/* ── Drag handle ── */}
          <div className="resize-handle" onMouseDown={onResizeDragStart} title="Drag to resize">
            <span className="resize-handle__grip" />
          </div>

          {/* ── Pipeline panel (IDE-style terminal zone) ── */}
          <div className="pipeline-zone" style={{ height: pipelineHeight }}>
            <div className="pipeline-zone__header">
              <div className="pipeline-zone__tabs">
                <span className="pipeline-zone__tab active">
                  PIPELINE TRACE
                  {conversation && conversation.turns.length > 0
                    ? ` · ${conversation.turns.length} turn${conversation.turns.length === 1 ? "" : "s"}`
                    : ""}
                </span>
              </div>
              <div className="pipeline-zone__actions">
                {conversation && conversation.turns.length > 0 && (
                  <button
                    type="button"
                    className={`icon-copy-btn ${traceCopied ? "copied" : ""}`}
                    onClick={() => void copyTrace()}
                    title={traceCopied ? "Copied!" : "Copy trace"}
                    aria-label="Copy trace"
                  >
                    {traceCopied ? <CheckIcon /> : <CopyIcon />}
                  </button>
                )}
              </div>
            </div>
            <div className="pipeline-zone__body">
              {conversation && conversation.turns.length > 0 ? (
                <div className="conversation-traces">
                  {conversation.turns.map((turn, index) => {
                    const collapsed = collapsedTurns.has(turn.task_id);
                    return (
                      <div key={`trace-${turn.task_id}`} className="conversation-trace-turn">
                        <button type="button" className="accordion-header trace-turn-header" onClick={() => toggleTurn(turn.task_id)}>
                          <span className="accordion-arrow">{collapsed ? "▶" : "▼"}</span>
                          <span>↳ turn {index + 1}: {turn.prompt}</span>
                        </button>
                        {!collapsed && (turn.trace.length > 0
                          ? <TraceSteps trace={turn.trace} />
                          : <p className="trace-empty">no trace steps for this turn.</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : result?.trace && result.trace.length > 0 ? (
                <TraceSteps trace={result.trace} />
              ) : loading ? (
                <p className="trace-empty">pipeline steps populate as execution proceeds…</p>
              ) : (
                <p className="trace-empty">{TRACE_PIPELINE_HINT}</p>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
