import { useTheme, HubIcon, MoonIcon, SunIcon } from "@observability-agent/frontend-core";

interface TileEntry {
  id: string;
  label: string;
  description: string;
  url: string;
  color: string;
  icon: JSX.Element;
}

const IconAgent = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
  </svg>
);

const IconHealth = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
  </svg>
);

const IconHistory = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);

const IconGateway = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
  </svg>
);



const IconOllama = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2a10 10 0 1 1 0 20A10 10 0 0 1 12 2z"/>
    <path d="M8 12h8M12 8v8"/>
  </svg>
);

const IconRedisCmd = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
  </svg>
);

const IconPgWeb = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);

const APPS: TileEntry[] = [
  {
    id: "agent-console",
    label: "Agent Console",
    description: "Chat with the AI agent. See live trace steps and tool decisions in real-time.",
    url: "http://localhost:4001",
    color: "#0ea5e9",
    icon: <IconAgent />,
  },
  {
    id: "health-dashboard",
    label: "Health Dashboard",
    description: "Real-time status of all services — backend, frontend, databases and LLM.",
    url: "http://localhost:4002",
    color: "#22c55e",
    icon: <IconHealth />,
  },
  {
    id: "task-history",
    label: "Task History",
    description: "Browse all persisted tasks. Inspect latency, token usage, and trace steps.",
    url: "http://localhost:4003",
    color: "#a855f7",
    icon: <IconHistory />,
  },
];

const BACKEND: TileEntry[] = [
  {
    id: "api-gateway",
    label: "API Gateway",
    description: "REST entry point for all frontend apps. Routes, auth, and rate limiting.",
    url: "http://localhost:3000",
    color: "#64748b",
    icon: <IconGateway />,
  },
];


const INFRA: TileEntry[] = [
  {
    id: "ollama",
    label: "Ollama LLM",
    description: "Local LLM runtime. Serves on-device models with OpenAI-compatible API.",
    url: "http://localhost:11434",
    color: "#0f172a",
    icon: <IconOllama />,
  },
  {
    id: "redis-commander",
    label: "Redis Commander",
    description: "Web UI to inspect and manage Redis keys and values.",
    url: "http://localhost:8081",
    color: "#dc2626",
    icon: <IconRedisCmd />,
  },
  {
    id: "pgweb",
    label: "PostgreSQL (pgweb)",
    description: "Browser-based PostgreSQL client. Browse tables, run queries, inspect data.",
    url: "http://localhost:8082",
    color: "#2563eb",
    icon: <IconPgWeb />,
  },
];

function Tile({ tile }: { tile: TileEntry }) {
  const host = tile.url.replace(/^https?:\/\//, "");
  return (
    <a href={tile.url} target="_blank" rel="noopener noreferrer" className="tile">
      <div className="tile__icon" style={{ background: tile.color }}>
        {tile.icon}
      </div>
      <h3 className="tile__title">{tile.label}</h3>
      <p className="tile__desc">{tile.description}</p>
      <span className="tile__url" style={{ color: tile.color }}>{host}</span>
    </a>
  );
}

function Section({ title, subtitle, tiles }: { title: string; subtitle: string; tiles: TileEntry[] }) {
  return (
    <section className="section">
      <div className="section__head">
        <h2 className="section__title">{title}</h2>
        <hr className="section__rule" />
        <p className="section__sub">{subtitle}</p>
      </div>
      <div className="tiles-grid">
        {tiles.map((t) => <Tile key={t.id} tile={t} />)}
      </div>
    </section>
  );
}

export function App() {
  const { theme, toggle: toggleTheme } = useTheme();

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__brand">
          <div className="topbar__hub-icon">
            <HubIcon />
          </div>
          <div className="topbar__text">
            <span className="topbar__title">Multi-Tools Hub</span>
            <span className="topbar__sub">Launch apps, services, and infra consoles from one place</span>
          </div>
        </div>
        <div className="topbar__right">
          <button className="theme-btn" onClick={toggleTheme} title="Toggle theme" aria-label="Toggle theme">
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
          <div className="topbar__badge">
            <HubIcon />
            <span>Agent Hub</span>
          </div>
        </div>
      </header>

      <main className="content">
        <p className="hero-hint">Click a tile to open that app or service.</p>

        <Section
          title="Apps"
          subtitle="React apps built on this platform."
          tiles={APPS}
        />

        <Section
          title="Backend"
          subtitle="Node microservices — direct REST access."
          tiles={BACKEND}
        />

        <Section
          title="Infrastructure"
          subtitle="Dev consoles — click to open admin UI."
          tiles={INFRA}
        />
      </main>
    </div>
  );
}
