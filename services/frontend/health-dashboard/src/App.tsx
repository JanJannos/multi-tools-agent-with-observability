import { useEffect, useRef, useState, useCallback } from "react";
import { useTheme, HubBackBtn, ThemeToggleBtn } from "@observability-agent/frontend-core";

// ─── Types ────────────────────────────────────────────────────────────────────

interface HealthData {
  status: string; overall: string;
  services: Record<string, string>;
  model: string | null; models: string[];
  provider: string | null;
  uptime_seconds: number | null; checked_at: string;
}

type ModalKind = "graph" | "redis" | "postgres" | "info";

interface ServiceMeta {
  label: string; icon: string; port?: number;
  modal: ModalKind;
  color: "cyan" | "purple" | "blue" | "green" | "orange" | "red";
  description: string;
  tech?: string[];
  endpoints?: { method: string; path: string; desc: string }[];
  externalClientUrl?: string;
  externalClientLabel?: string;
}

// ─── Service Config ───────────────────────────────────────────────────────────

const SERVICE_META: Record<string, ServiceMeta> = {
  "observability-agent-service": {
    label: "API Gateway", icon: "⬡", port: 3000, modal: "info", color: "cyan",
    description: "Express.js API gateway. Accepts client requests, enforces CORS, and proxies work to the agent-service. Persists traces to PostgreSQL and exposes the health + task REST API.",
    tech: ["Node.js", "Express", "TypeORM", "PostgreSQL", "Redis"],
    endpoints: [
      { method: "POST", path: "/task", desc: "Submit a new task" },
      { method: "GET",  path: "/task/:id", desc: "Poll task status" },
      { method: "GET",  path: "/tasks", desc: "All persisted tasks" },
      { method: "GET",  path: "/health", desc: "Full stack health check" },
    ],
  },
  "agent-service": {
    label: "LangGraph", icon: "⬡", port: 3001, modal: "graph", color: "purple",
    description: "LangGraph-powered reasoning engine. Routes queries to the right tool via an LLM, executes it, and synthesizes a plain-English answer. Each step is traced.",
    tech: ["LangGraph", "LangChain", "Ollama", "Groq", "Claude", "GPT-4o"],
  },
  "agent-console-service": {
    label: "UI Console", icon: "⬡", port: 4001, modal: "info", color: "blue",
    description: "React chat interface. Type a question, submit, and watch the live pipeline trace unfold — tool selection, raw output, and the final synthesised answer.",
    tech: ["React 18", "TypeScript", "Express (SPA server)"],
    endpoints: [
      { method: "GET", path: "http://localhost:4001", desc: "Open chat UI" },
    ],
  },
  "health-dashboard": {
    label: "Health Dash", icon: "⬡", port: 4002, modal: "info", color: "green",
    description: "This dashboard. Polls /api/health every 5 s and renders live up/down status for every service. Also hosts the embedded Redis and PostgreSQL browsers.",
    tech: ["React 18", "TypeScript", "Express", "ioredis", "node-postgres"],
  },
  "ollama": {
    label: "Ollama LLM", icon: "⬡", port: 11434, modal: "info", color: "orange",
    description: "Local LLM inference server. Hosts quantised models on CPU/GPU — no cloud dependency required. The agent-service uses it as the primary LLM with Groq/Claude/GPT as fallbacks.",
    tech: ["Ollama", "qwen2.5:3b"],
    endpoints: [
      { method: "GET", path: "/api/tags", desc: "List loaded models" },
      { method: "POST", path: "/api/generate", desc: "Text generation" },
      { method: "POST", path: "/api/chat", desc: "Chat completion" },
    ],
  },
  "postgres": {
    label: "PostgreSQL", icon: "⬡", port: 5432, modal: "postgres", color: "blue",
    description: "PostgreSQL 16. Stores all agent tasks, trace steps, and token usage. Also hosts the product catalog SQLite-mirror for the DB query tool.",
    tech: ["PostgreSQL 16", "TypeORM"],
    externalClientUrl: "http://localhost:8082",
    externalClientLabel: "pgweb",
  },
  "redis": {
    label: "Redis", icon: "⬡", port: 6379, modal: "redis", color: "red",
    description: "Redis 7. Used as a pub/sub channel for streaming task progress events, and as an optional cache layer for LLM responses.",
    tech: ["Redis 7", "ioredis"],
    externalClientUrl: "http://localhost:8081",
    externalClientLabel: "Redis Commander",
  },
};

const SERVICE_ORDER = [
  "observability-agent-service", "agent-service", "agent-console-service",
  "health-dashboard", "ollama", "postgres", "redis",
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatUptime(secs: number): string {
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ${secs % 60}s`;
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60);
  return `${h}h ${m}m`;
}

// ─── LangGraph Visualization ──────────────────────────────────────────────────

function GraphModal() {
  return (
    <div className="modal-graph">
      <p className="modal-graph-caption">
        Compiled LangGraph — <span className="hl-purple">agent</span> routes via LLM,{" "}
        <span className="hl-cyan">tools</span> execute and return control.
      </p>
      <svg viewBox="0 0 560 420" className="graph-svg" aria-label="LangGraph diagram">
        <defs>
          <marker id="arr-cyan" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="var(--cyan)" />
          </marker>
          <marker id="arr-purple" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="var(--purple)" />
          </marker>
          <marker id="arr-green" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="var(--green)" />
          </marker>
          <marker id="arr-red" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="var(--red)" />
          </marker>
          <filter id="glow-cyan">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="glow-purple">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* ── Edges (drawn behind nodes) ── */}

        {/* START → AGENT */}
        <line x1="280" y1="68" x2="280" y2="148"
          stroke="var(--cyan)" strokeWidth="1.5" markerEnd="url(#arr-cyan)" />

        {/* AGENT → END  (final / max steps) */}
        <line x1="280" y1="210" x2="280" y2="318"
          stroke="var(--red)" strokeWidth="1.5" strokeDasharray="5 3" markerEnd="url(#arr-red)" />
        <text x="288" y="268" fill="var(--red)" fontSize="10" fontFamily="JetBrains Mono, monospace">
          final / max steps
        </text>

        {/* AGENT → TOOLS  (tool call) */}
        <path d="M380,185 C430,185 445,235 445,250"
          fill="none" stroke="var(--purple)" strokeWidth="1.5" markerEnd="url(#arr-purple)" />
        <text x="408" y="224" fill="var(--purple)" fontSize="10" fontFamily="JetBrains Mono, monospace">
          tool call
        </text>

        {/* TOOLS → AGENT  (result) */}
        <path d="M420,258 C370,258 340,230 340,210"
          fill="none" stroke="var(--cyan)" strokeWidth="1.5" markerEnd="url(#arr-cyan)" />
        <text x="336" y="248" fill="var(--cyan)" fontSize="10" fontFamily="JetBrains Mono, monospace">
          result
        </text>

        {/* AGENT self-loop  (re-route) */}
        <path d="M180,175 C110,175 110,185 110,185 C110,195 140,195 180,195"
          fill="none" stroke="var(--text-dim)" strokeWidth="1.2" strokeDasharray="4 3"
          markerEnd="url(#arr-cyan)" />
        <text x="55" y="183" fill="var(--text-dim)" fontSize="10" fontFamily="JetBrains Mono, monospace">
          re-route
        </text>

        {/* ── Nodes ── */}

        {/* START */}
        <circle cx="280" cy="46" r="22" fill="rgba(0,255,136,0.08)"
          stroke="var(--green)" strokeWidth="1.5" filter="url(#glow-cyan)" />
        <text x="280" y="51" textAnchor="middle" fill="var(--green)"
          fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">START</text>

        {/* AGENT node */}
        <rect x="160" y="150" width="240" height="60" rx="10"
          fill="rgba(168,85,247,0.08)" stroke="var(--purple)" strokeWidth="1.5"
          filter="url(#glow-purple)" />
        <text x="280" y="172" textAnchor="middle" fill="var(--purple)"
          fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">AGENT NODE</text>
        <text x="280" y="190" textAnchor="middle" fill="var(--text-muted)"
          fontSize="9" fontFamily="JetBrains Mono, monospace">LLM routing + synthesis</text>
        <text x="280" y="203" textAnchor="middle" fill="var(--text-dim)"
          fontSize="8" fontFamily="JetBrains Mono, monospace">agentNode.ts</text>

        {/* TOOLS node */}
        <rect x="400" y="252" width="160" height="60" rx="10"
          fill="rgba(0,229,255,0.06)" stroke="var(--cyan)" strokeWidth="1.5"
          filter="url(#glow-cyan)" />
        <text x="480" y="274" textAnchor="middle" fill="var(--cyan)"
          fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">TOOLS NODE</text>
        <text x="480" y="292" textAnchor="middle" fill="var(--text-muted)"
          fontSize="9" fontFamily="JetBrains Mono, monospace">calculator · weather · search</text>
        <text x="480" y="304" textAnchor="middle" fill="var(--text-dim)"
          fontSize="8" fontFamily="JetBrains Mono, monospace">toolNode.ts</text>

        {/* END */}
        <circle cx="280" cy="340" r="22" fill="rgba(255,68,68,0.08)"
          stroke="var(--red)" strokeWidth="1.5" />
        <text x="280" y="345" textAnchor="middle" fill="var(--red)"
          fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">END</text>

        {/* Conditional badge on AGENT */}
        <rect x="352" y="153" width="110" height="16" rx="4"
          fill="rgba(168,85,247,0.12)" stroke="rgba(168,85,247,0.3)" strokeWidth="0.8" />
        <text x="407" y="164" textAnchor="middle" fill="var(--purple)"
          fontSize="8.5" fontFamily="JetBrains Mono, monospace">conditional edges</text>
      </svg>

      <div className="graph-legend">
        <div className="legend-item"><span className="legend-dot" style={{ background: "var(--green)" }} />START / END</div>
        <div className="legend-item"><span className="legend-dot" style={{ background: "var(--purple)" }} />AGENT — LLM decides next step</div>
        <div className="legend-item"><span className="legend-dot" style={{ background: "var(--cyan)" }} />TOOLS — executes the chosen tool</div>
        <div className="legend-item"><span className="legend-dot" style={{ background: "var(--red)" }} />Terminates on final answer or max-steps</div>
      </div>
    </div>
  );
}

// ─── Redis Browser ────────────────────────────────────────────────────────────

interface RedisKey { key: string; type: string; ttl: number; }
interface RedisKeyDetail { key: string; type: string; ttl: number; value: unknown; }

function RedisBrowser() {
  const [keys, setKeys] = useState<RedisKey[]>([]);
  const [total, setTotal] = useState(0);
  const [pattern, setPattern] = useState("*");
  const [selected, setSelected] = useState<RedisKeyDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingKey, setLoadingKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchKeys = useCallback(async (pat: string) => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/redis/keys?pattern=${encodeURIComponent(pat)}`);
      const data = await res.json() as { keys: RedisKey[]; total: number; error?: string };
      if (data.error) throw new Error(data.error);
      setKeys(data.keys); setTotal(data.total);
    } catch (e) { setError(String(e)); }
    setLoading(false);
  }, []);

  const fetchKey = useCallback(async (key: string) => {
    setLoadingKey(true);
    try {
      const res = await fetch(`/api/redis/key/${encodeURIComponent(key)}`);
      const data = await res.json() as RedisKeyDetail & { error?: string };
      if (data.error) throw new Error(data.error);
      setSelected(data);
    } catch (e) { setError(String(e)); }
    setLoadingKey(false);
  }, []);

  useEffect(() => { fetchKeys("*"); }, [fetchKeys]);

  const TYPE_COLOR: Record<string, string> = {
    string: "var(--cyan)", hash: "var(--purple)", list: "var(--orange)",
    set: "var(--green)", zset: "var(--blue)", none: "var(--text-dim)",
  };

  return (
    <div className="db-browser">
      <div className="db-sidebar">
        <div className="db-search-row">
          <input
            className="db-input"
            value={pattern}
            onChange={e => setPattern(e.target.value)}
            onKeyDown={e => e.key === "Enter" && fetchKeys(pattern)}
            placeholder="pattern (e.g. *)"
          />
          <button className="db-btn" onClick={() => fetchKeys(pattern)}>SCAN</button>
        </div>
        <div className="db-count">{total} keys{keys.length < total ? ` (showing ${keys.length})` : ""}</div>
        {loading ? (
          <div className="db-loading">scanning…</div>
        ) : (
          <div className="db-list">
            {keys.length === 0 && <div className="db-empty">no keys found</div>}
            {keys.map(k => (
              <div
                key={k.key}
                className={`db-list-item ${selected?.key === k.key ? "active" : ""}`}
                onClick={() => fetchKey(k.key)}
              >
                <span className="redis-type" style={{ color: TYPE_COLOR[k.type] ?? "var(--text-dim)" }}>
                  {k.type.toUpperCase()}
                </span>
                <span className="db-list-label">{k.key}</span>
                {k.ttl > 0 && <span className="redis-ttl">{k.ttl}s</span>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="db-main">
        {error && <div className="db-error">{error}</div>}
        {!selected && !loadingKey && (
          <div className="db-placeholder">← select a key to inspect its value</div>
        )}
        {loadingKey && <div className="db-loading">loading…</div>}
        {selected && !loadingKey && (
          <div className="db-detail">
            <div className="db-detail-header">
              <span className="redis-type-big" style={{ color: TYPE_COLOR[selected.type] ?? "var(--text-dim)" }}>
                {selected.type.toUpperCase()}
              </span>
              <span className="db-detail-key">{selected.key}</span>
              {selected.ttl > 0 && <span className="redis-ttl-big">TTL {selected.ttl}s</span>}
              {selected.ttl === -1 && <span className="redis-ttl-big" style={{ color: "var(--text-dim)" }}>no expiry</span>}
            </div>
            <pre className="db-value-pre">{JSON.stringify(selected.value, null, 2)}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── PostgreSQL Browser ───────────────────────────────────────────────────────

interface PgTable { table_name: string; size: string; columns: string; approx_rows: number; }
interface PgColumn { column_name: string; data_type: string; }
interface PgTableData { rows: Record<string, unknown>[]; columns: PgColumn[]; total: number; limit: number; offset: number; }

function PgBrowser() {
  const [tables, setTables] = useState<PgTable[]>([]);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [tableData, setTableData] = useState<PgTableData | null>(null);
  const [sql, setSql] = useState("");
  const [queryResult, setQueryResult] = useState<{ rows: Record<string, unknown>[]; rowCount: number | null } | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [offset, setOffset] = useState(0);
  const [tab, setTab] = useState<"browse" | "query">("browse");
  const LIMIT = 50;

  useEffect(() => {
    fetch("/api/pg/tables")
      .then(r => r.json() as Promise<{ tables: PgTable[]; error?: string }>)
      .then(d => { if (!d.error) setTables(d.tables); })
      .catch(() => {});
  }, []);

  const loadTable = useCallback(async (name: string, off: number) => {
    setLoading(true); setQueryResult(null); setQueryError(null);
    try {
      const res = await fetch(`/api/pg/table/${encodeURIComponent(name)}?limit=${LIMIT}&offset=${off}`);
      const data = await res.json() as PgTableData & { error?: string };
      if (data.error) throw new Error(data.error);
      setTableData(data); setOffset(off);
    } catch (e) { setQueryError(String(e)); }
    setLoading(false);
  }, []);

  const selectTable = (name: string) => {
    setSelectedTable(name); setOffset(0); setTab("browse"); loadTable(name, 0);
  };

  const runQuery = async () => {
    setLoading(true); setQueryError(null); setQueryResult(null);
    try {
      const res = await fetch("/api/pg/query", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql }),
      });
      const data = await res.json() as { rows: Record<string, unknown>[]; rowCount: number | null; error?: string };
      if (data.error) throw new Error(data.error);
      setQueryResult(data);
    } catch (e) { setQueryError(String(e)); }
    setLoading(false);
  };

  const displayRows = tab === "query" && queryResult ? queryResult.rows : tableData?.rows ?? [];
  const displayCols = tab === "query" && queryResult
    ? (queryResult.rows[0] ? Object.keys(queryResult.rows[0]).map(c => ({ column_name: c, data_type: "" })) : [])
    : tableData?.columns ?? [];

  return (
    <div className="db-browser">
      <div className="db-sidebar">
        <div className="db-sidebar-title">TABLES</div>
        <div className="db-list">
          {tables.map(t => (
            <div
              key={t.table_name}
              className={`db-list-item ${selectedTable === t.table_name ? "active" : ""}`}
              onClick={() => selectTable(t.table_name)}
            >
              <span className="db-list-label">{t.table_name}</span>
              <span className="pg-size">{t.size}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="db-main pg-main">
        <div className="pg-tabs">
          <button className={`pg-tab ${tab === "browse" ? "active" : ""}`} onClick={() => setTab("browse")}>BROWSE</button>
          <button className={`pg-tab ${tab === "query" ? "active" : ""}`} onClick={() => setTab("query")}>SQL</button>
        </div>

        {tab === "query" && (
          <div className="pg-query-box">
            <textarea
              className="pg-sql-input"
              value={sql}
              onChange={e => setSql(e.target.value)}
              placeholder="SELECT * FROM agent_tasks LIMIT 10;"
              rows={4}
            />
            <button className="db-btn" onClick={runQuery} disabled={loading || !sql.trim()}>
              {loading ? "RUNNING…" : "▶ RUN"}
            </button>
          </div>
        )}

        {queryError && <div className="db-error">{queryError}</div>}

        {tab === "browse" && !selectedTable && (
          <div className="db-placeholder">← select a table to browse its data</div>
        )}

        {loading && <div className="db-loading">querying…</div>}

        {!loading && displayCols.length > 0 && (
          <>
            {tab === "browse" && tableData && (
              <div className="pg-row-info">
                {tableData.total.toLocaleString()} rows · showing {tableData.offset + 1}–{Math.min(tableData.offset + LIMIT, tableData.total)}
              </div>
            )}
            {tab === "query" && queryResult && (
              <div className="pg-row-info">{queryResult.rowCount ?? queryResult.rows.length} rows returned</div>
            )}
            <div className="pg-table-wrap">
              <table className="pg-table">
                <thead>
                  <tr>
                    {displayCols.map(c => (
                      <th key={c.column_name}>
                        {c.column_name}
                        {c.data_type && <span className="pg-col-type">{c.data_type}</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((row, i) => (
                    <tr key={i}>
                      {displayCols.map(c => (
                        <td key={c.column_name}>
                          {row[c.column_name] == null
                            ? <span className="pg-null">NULL</span>
                            : String(row[c.column_name])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {tab === "browse" && tableData && tableData.total > LIMIT && (
              <div className="pg-pagination">
                <button className="db-btn sm" disabled={offset === 0}
                  onClick={() => loadTable(selectedTable!, offset - LIMIT)}>← PREV</button>
                <span className="pg-page-info">page {Math.floor(offset / LIMIT) + 1} / {Math.ceil(tableData.total / LIMIT)}</span>
                <button className="db-btn sm" disabled={offset + LIMIT >= tableData.total}
                  onClick={() => loadTable(selectedTable!, offset + LIMIT)}>NEXT →</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── Info Modal ───────────────────────────────────────────────────────────────

function InfoModal({ name, status }: { name: string; status: string }) {
  const meta = SERVICE_META[name];
  if (!meta) return null;
  const ok = status === "reachable";

  return (
    <div className="info-modal">
      <p className="info-desc">{meta.description}</p>

      {meta.tech && (
        <div className="info-section">
          <div className="info-section-title">TECH STACK</div>
          <div className="info-tags">
            {meta.tech.map(t => <span key={t} className={`info-tag tag-${meta.color}`}>{t}</span>)}
          </div>
        </div>
      )}

      {meta.endpoints && meta.endpoints.length > 0 && (
        <div className="info-section">
          <div className="info-section-title">ENDPOINTS</div>
          <div className="info-endpoints">
            {meta.endpoints.map((ep, i) => (
              <div key={i} className="info-endpoint">
                <span className={`ep-method ep-${ep.method.toLowerCase()}`}>{ep.method}</span>
                <code className="ep-path">{ep.path}</code>
                <span className="ep-desc">{ep.desc}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="info-footer">
        <div className={`info-status-pill ${ok ? "ok" : "down"}`}>
          {ok ? "● REACHABLE" : "○ UNREACHABLE"}
        </div>
        {meta.port && (
          <a
            href={`http://localhost:${meta.port}`}
            target="_blank"
            rel="noopener noreferrer"
            className="info-open-btn"
          >
            OPEN :{ meta.port} ↗
          </a>
        )}
      </div>
    </div>
  );
}

// ─── Modal Shell ──────────────────────────────────────────────────────────────

function Modal({ name, status, onClose }: { name: string; status: string; onClose: () => void }) {
  const meta = SERVICE_META[name] ?? { label: name, icon: "⬡", modal: "info" as ModalKind, color: "cyan" as const, description: "" };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const TITLES: Record<ModalKind, string> = {
    graph: "LangGraph — Agent Workflow",
    redis: "Redis Browser",
    postgres: "PostgreSQL Browser",
    info: meta.label,
  };

  const fullscreen = meta.modal === "redis" || meta.modal === "postgres";

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal-panel ${fullscreen ? "modal-panel--full" : ""}`}>
        <div className={`modal-header modal-header--${meta.color}`}>
          <div className="modal-header-left">
            <span className={`modal-badge badge--${meta.color}`}>{meta.label}</span>
            {meta.port && <span className="modal-port">:{meta.port}</span>}
            <span className="modal-title">{TITLES[meta.modal]}</span>
          </div>
          <div className="modal-header-right">
            {meta.externalClientUrl && (
              <a
                href={meta.externalClientUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`modal-ext-btn ext-btn--${meta.color}`}
              >
                OPEN {meta.externalClientLabel ?? "CLIENT"} ↗
              </a>
            )}
            <button className="modal-close" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="modal-body">
          {meta.modal === "graph"    && <GraphModal />}
          {meta.modal === "redis"    && <RedisBrowser />}
          {meta.modal === "postgres" && <PgBrowser />}
          {meta.modal === "info"     && <InfoModal name={name} status={status} />}
        </div>
      </div>
    </div>
  );
}

// ─── Service Card ─────────────────────────────────────────────────────────────

function StatusDot({ status }: { status: string }) {
  const ok = status === "reachable", unknown = status === "unknown";
  return <span className={`status-dot ${ok ? "ok" : unknown ? "unknown" : "down"}`} />;
}

function ServiceCard({
  name, status, uptime, onClick,
}: { name: string; status: string; uptime?: number; onClick: () => void }) {
  const meta = SERVICE_META[name] ?? { label: name, icon: "⬡", color: "cyan", modal: "info" };
  const ok = status === "reachable", unknown = status === "unknown";
  const statusClass = ok ? "up" : unknown ? "unknown" : "down";
  const ACTION_LABEL: Record<ModalKind, string> = {
    graph: "VIEW GRAPH", redis: "OPEN CLIENT", postgres: "OPEN CLIENT", info: "DETAILS",
  };

  return (
    <div className={`service-card ${statusClass} service-card--clickable`} onClick={onClick}>
      <div className="card-header">
        <StatusDot status={status} />
        <span className="card-name">{meta.label}</span>
        <span className={`card-badge ${statusClass}`}>{ok ? "UP" : unknown ? "—" : "DOWN"}</span>
      </div>
      <div className="card-detail">
        <span className="card-key">{name}</span>
        {meta.port && <span className="card-port">:{meta.port}</span>}
      </div>
      {!ok && !unknown && <div className="card-error">{status}</div>}
      {ok && uptime !== undefined && uptime !== null && (
        <div className="card-uptime">up {formatUptime(uptime)}</div>
      )}
      <div className={`card-action action--${meta.color}`}>
        {ACTION_LABEL[meta.modal]} →
      </div>
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────

export function App() {
  const [data, setData] = useState<HealthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const { theme, toggle: toggleTheme } = useTheme();

  const [activeModal, setActiveModal] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchHealth = useCallback(async () => {
    try {
      const resp = await fetch("/api/health");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json() as HealthData;
      setData(json); setError(null); setLastCheck(new Date());
    } catch (e) { setError(e instanceof Error ? e.message : "fetch failed"); }
  }, []);

  useEffect(() => {
    fetchHealth();
    intervalRef.current = setInterval(fetchHealth, 5000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [fetchHealth]);

  useEffect(() => { document.documentElement.setAttribute("data-theme", theme); }, [theme]);

  const allServices = SERVICE_ORDER.map(name => ({
    name, status: data?.services[name] ?? "unknown",
  }));

  const upCount = allServices.filter(s => s.status === "reachable").length;
  const downCount = allServices.filter(s => s.status !== "reachable" && s.status !== "unknown").length;
  const overall = data?.overall ?? "unknown";
  const activeStatus = activeModal ? (allServices.find(s => s.name === activeModal)?.status ?? "unknown") : "unknown";

  return (
    <div className="app-shell">
      <header className="top-bar">
        <h1>System Health</h1>
        <div className="top-bar-right">
          {lastCheck && <span className="api-pill">{lastCheck.toLocaleTimeString()}</span>}
          <span className={`overall-badge ${overall}`}>
            {overall === "ok" ? "ALL SYSTEMS OK" : overall === "degraded" ? "DEGRADED" : "CHECKING…"}
          </span>
          <HubBackBtn />
          <ThemeToggleBtn theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <main className="dashboard">
        {error && <div className="error-banner">⚠ {error}</div>}

        <div className="stats-row">
          <div className="stat">
            <span className="stat-val ok">{upCount} / {allServices.length}</span>
            <span className="stat-label">SERVICES UP</span>
          </div>
          <div className="stat">
            <span className="stat-val down">{downCount}</span>
            <span className="stat-label">SERVICES DOWN</span>
          </div>
          {data?.provider && (
            <div className="stat model-stat">
              <span className="stat-val model">{data.provider.toUpperCase()}</span>
              <span className="stat-label">ACTIVE PROVIDER</span>
            </div>
          )}
          {data?.model && (
            <div className="stat model-stat">
              <span className="stat-val model">{data.model}</span>
              <span className="stat-label">ACTIVE MODEL</span>
            </div>
          )}
          {data?.uptime_seconds != null && (
            <div className="stat">
              <span className="stat-val">{formatUptime(data.uptime_seconds)}</span>
              <span className="stat-label">API UPTIME</span>
            </div>
          )}
        </div>

        <div className="cards-grid">
          {allServices.map(({ name, status }) => {
            const meta = SERVICE_META[name];
            const handleClick = meta?.externalClientUrl
              ? () => window.open(meta.externalClientUrl, "_blank", "noopener,noreferrer")
              : () => setActiveModal(name);
            return (
              <ServiceCard
                key={name} name={name} status={status}
                uptime={name === "observability-agent-service" ? (data?.uptime_seconds ?? undefined) : undefined}
                onClick={handleClick}
              />
            );
          })}
        </div>

        {data?.models && data.models.length > 1 && (
          <div className="models-row">
            <span className="models-label">MODELS</span>
            {data.models.map(m => <span key={m} className="model-pill">{m}</span>)}
          </div>
        )}
      </main>

      {activeModal && (
        <Modal name={activeModal} status={activeStatus} onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
}
