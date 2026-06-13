import { useCallback, useEffect, useState } from "react";
import { useTheme, HubBackBtn, ThemeToggleBtn } from "@observability-agent/frontend-core";

interface TaskRecord {
  id: string;
  prompt: string;
  status: "running" | "completed" | "failed";
  answer: string | null;
  error: string | null;
  latencyMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  createdAt: string;
  completedAt: string | null;
  previousTaskId: string | null;
}

interface TraceStep {
  stepIndex: number;
  type: string;
  reasoning?: string;
  toolName?: string;
  result?: string | null;
  cached?: boolean;
  durationMs?: number;
  timestamp: string;
}

interface ApiTraceStep {
  step: number;
  type: string;
  phase: string;
  reasoning?: string;
  tool?: string;
  result?: string | null;
  cached?: boolean;
  duration_ms?: number;
}

interface TaskDetail {
  task_id: string;
  status: string;
  answer: string | null;
  error?: string;
  latency_ms: number | null;
  tokens: { prompt: number; completion: number } | null;
  trace: ApiTraceStep[];
}

const STEP_COLORS: Record<string, string> = {
  request: "cyan",
  tool_catalog: "blue",
  llm_route: "purple",
  tool_execute: "orange",
  llm_synthesize: "green",
  response: "cyan",
  error: "red",
};

const fmt = (ms: number | null | undefined): string =>
  ms == null ? "—" : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;

const fmtDate = (iso: string): string => {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
};

function StatusBadge({ status }: { status: string }) {
  const color = status === "completed" ? "green" : status === "failed" ? "red" : "orange";
  return <span className={`badge badge--${color}`}>{status}</span>;
}

function TracePanel({ taskId, task }: { taskId: string; task: TaskRecord }) {
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/tasks/${taskId}`)
      .then((r) => r.json())
      .then((d) => { setDetail(d as TaskDetail); setLoading(false); })
      .catch(() => { setFetchError("Failed to load trace"); setLoading(false); });
  }, [taskId]);

  if (loading) return <div className="trace-loading">loading trace…</div>;
  if (fetchError) return <div className="trace-error">{fetchError}</div>;
  if (!detail) return null;

  const lastNonErrorStep = [...detail.trace].reverse().find((s) => s.type !== "error");
  const failedAt = detail.trace.find((s) => s.type === "error");

  return (
    <div className="trace-panel">
      {task.status === "failed" && (
        <div className="failure-summary">
          <div className="failure-summary__row">
            <span className="failure-summary__key">WHY</span>
            <span className="failure-summary__val failure-summary__val--error">
              {task.error ?? detail.error ?? "Unknown error"}
            </span>
          </div>
          <div className="failure-summary__row">
            <span className="failure-summary__key">WHEN</span>
            <span className="failure-summary__val">
              {task.completedAt
                ? new Date(task.completedAt).toLocaleString()
                : new Date(task.createdAt).toLocaleString()}
              {task.latencyMs != null && ` — after ${fmt(task.latencyMs)}`}
            </span>
          </div>
          <div className="failure-summary__row">
            <span className="failure-summary__key">HOW FAR</span>
            <span className="failure-summary__val">
              {lastNonErrorStep
                ? `Reached step ${lastNonErrorStep.step + 1}: ${lastNonErrorStep.phase}`
                : "Failed at start"}
              {failedAt?.reasoning ? ` — ${failedAt.reasoning}` : ""}
            </span>
          </div>
        </div>
      )}

      {detail.trace.map((step, i) => {
        const color = STEP_COLORS[step.type] ?? "blue";
        return (
          <div key={i} className={`trace-step trace-step--${color}`}>
            <div className="trace-step__header">
              <span className="trace-step__idx">#{step.step + 1}</span>
              <span className={`trace-step__type tag--${color}`}>{step.type.toUpperCase()}</span>
              {step.tool && <span className="trace-step__tool">{step.tool}</span>}
              {step.duration_ms != null && (
                <span className="trace-step__dur">{fmt(step.duration_ms)}</span>
              )}
              {step.cached && <span className="trace-step__cached">CACHED</span>}
            </div>
            <div className="trace-step__label">{step.phase}</div>
            {step.reasoning && step.reasoning !== step.phase && (
              <div className="trace-step__reasoning">{step.reasoning}</div>
            )}
            {step.result && (
              <div className="trace-step__result">
                {step.result.length > 300 ? step.result.slice(0, 300) + "…" : step.result}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TaskRow({ task }: { task: TaskRecord }) {
  const [expanded, setExpanded] = useState(false);
  const tokens = (task.promptTokens ?? 0) + (task.completionTokens ?? 0);

  return (
    <>
      <div className={`task-row task-row--${task.status}`} onClick={() => setExpanded((e) => !e)}>
        <div className="task-row__toggle">{expanded ? "▾" : "▸"}</div>
        <div className="task-row__time">{fmtDate(task.createdAt)}</div>
        <StatusBadge status={task.status} />
        <div className="task-row__prompt">{task.prompt}</div>
        <div className="task-row__latency">{fmt(task.latencyMs)}</div>
        <div className="task-row__tokens">{tokens > 0 ? `${tokens}t` : "—"}</div>
      </div>
      {expanded && (
        <div className="task-expand">
          {task.answer && (
            <div className="task-expand__answer">
              <span className="task-expand__label">Answer</span>
              <span className="task-expand__text">{task.answer}</span>
            </div>
          )}
          {task.error && (
            <div className="task-expand__error">
              <span className="task-expand__label">Error</span>
              <span className="task-expand__text">{task.error}</span>
            </div>
          )}
          <TracePanel taskId={task.id} task={task} />
        </div>
      )}
    </>
  );
}

export function App() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const { theme, toggle: toggleTheme } = useTheme();
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchTasks = useCallback(() => {
    fetch("/api/tasks?limit=100&offset=0")
      .then((r) => {
        if (!r.ok) throw new Error(`Backend error ${r.status}`);
        return r.json();
      })
      .then((d: unknown) => {
        setTasks(Array.isArray(d) ? d as TaskRecord[] : []);
        setFetchError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setFetchError(err instanceof Error ? err.message : "Failed to load tasks");
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchTasks();
    if (!autoRefresh) return;
    const id = setInterval(fetchTasks, 4000);
    return () => clearInterval(id);
  }, [fetchTasks, autoRefresh]);


  const completed = tasks.filter((t) => t.status === "completed").length;
  const failed = tasks.filter((t) => t.status === "failed").length;
  const running = tasks.filter((t) => t.status === "running").length;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__brand">
          <span className="topbar__logo">multi-tools</span>
          <span className="topbar__slash">/</span>
          <span className="topbar__sub">task history</span>
        </div>
        <div className="topbar__stats">
          <span className="stat stat--green">{completed} done</span>
          <span className="stat stat--red">{failed} failed</span>
          {running > 0 && <span className="stat stat--orange">{running} running</span>}
          <span className="stat stat--dim">{tasks.length} total</span>
        </div>
        <div className="topbar__actions">
          <button
            className={`refresh-btn ${autoRefresh ? "refresh-btn--on" : ""}`}
            onClick={() => setAutoRefresh((v) => !v)}
            title="Toggle auto-refresh"
          >
            {autoRefresh ? "⟳ live" : "⟳ paused"}
          </button>
          <HubBackBtn />
          <ThemeToggleBtn theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <main className="content">
        {fetchError && (
          <div className="error-banner">⚠ {fetchError} — is the API Gateway running on :3000?</div>
        )}
        {loading ? (
          <div className="empty">loading…</div>
        ) : tasks.length === 0 && !fetchError ? (
          <div className="empty">No tasks yet. Run a query in Agent Console.</div>
        ) : !fetchError && (
          <div className="task-list">
            <div className="task-list__header">
              <div className="task-list__col task-list__col--toggle" />
              <div className="task-list__col">Time</div>
              <div className="task-list__col">Status</div>
              <div className="task-list__col task-list__col--prompt">Prompt</div>
              <div className="task-list__col">Latency</div>
              <div className="task-list__col">Tokens</div>
            </div>
            {tasks.map((t) => <TaskRow key={t.id} task={t} />)}
          </div>
        )}
      </main>

      <footer className="footer">
        <span>GET /tasks — persisted to PostgreSQL</span>
      </footer>
    </div>
  );
}
