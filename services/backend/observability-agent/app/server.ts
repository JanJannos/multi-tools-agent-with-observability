import type { NextFunction, Request, Response } from "express";
import {
  BaseApp,
  createErrorHandler,
  createHealthRoutes,
  createLogger,
  createServiceConfig,
  createTaskRoutes,
  resolveOllamaModels,
} from "@observability-agent/core";
import { createHealthController } from "./controllers/healthController";
import { createTaskController } from "./controllers/taskController";
import { AgentProxyService } from "./services/AgentProxyService";

const startedAt = Date.now();
const config = createServiceConfig(import.meta.url);
const ollamaModels = resolveOllamaModels(config);
const SERVICE_NAME = "observability-agent-service";
const logger = createLogger(SERVICE_NAME);
const corsOrigin = String(config.corsOrigin);

class ObservabilityAgentGateway extends BaseApp {
  configure = (): void => {
    const proxy = new AgentProxyService(String(config.agentServiceUrl));
    const taskController = createTaskController(proxy);
    const healthController = createHealthController({
      agentServiceUrl: String(config.agentServiceUrl),
      ollamaBaseUrl: String(config.ollamaBaseUrl),
      postgresUrl: String(config.postgresUrl),
      redisUrl: String(config.redisUrl),
      model: ollamaModels[0],
      models: ollamaModels,
      startedAt,
    });

    this.app.use((req: Request, res: Response, next: NextFunction) => {
      res.setHeader("Access-Control-Allow-Origin", corsOrigin);
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") {
        res.sendStatus(204);
        return;
      }
      next();
    });

    this.app.get("/", (_req: Request, res: Response) => {
      const uptimeSec = Math.floor((Date.now() - startedAt) / 1000);
      res.setHeader("Content-Type", "text/html").send(`<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>API Gateway</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    :root{--bg:#0d1117;--bg-card:#161b22;--border:#21262d;--text-base:#e6edf3;--text-muted:#8b949e;--text-dim:#484f58}
    [data-theme="light"]{--bg:#f0f4ff;--bg-card:#ffffff;--border:#d1daf5;--text-base:#0f1a35;--text-muted:#3d5a8a;--text-dim:#7b93c4}
    body{font-family:ui-monospace,monospace;background:var(--bg);color:var(--text-base);min-height:100vh;padding:0;transition:background 0.25s,color 0.25s}
    /* topbar */
    .topbar{display:flex;align-items:center;justify-content:space-between;padding:1rem 2rem;background:var(--bg-card);border-bottom:1px solid var(--border);position:sticky;top:0}
    .topbar-left{display:flex;align-items:center;gap:0.9rem}
    .hub-icon{width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg,#6366f1,#8b5cf6);display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0}
    .hub-icon svg{width:24px;height:24px}
    .topbar-text{display:flex;flex-direction:column;gap:0.1rem}
    .topbar-title{font-size:1.1rem;font-weight:700;letter-spacing:-0.02em;color:var(--text-base)}
    .topbar-sub{font-size:0.78rem;color:var(--text-muted)}
    .topbar-right{display:flex;align-items:center;gap:0.5rem}
    /* hub back btn — matches shared React component */
    .hub-back-btn{display:flex;align-items:center;gap:0.35rem;padding:0.3rem 0.75rem 0.3rem 0.6rem;border-radius:999px;background:rgba(99,102,241,0.12);color:#818cf8;font-size:0.75rem;font-weight:700;text-decoration:none;border:1px solid rgba(99,102,241,0.2);transition:background 0.15s,border-color 0.15s,color 0.15s;flex-shrink:0;line-height:1}
    .hub-back-btn svg{width:14px;height:14px;flex-shrink:0}
    .hub-back-btn:hover{background:rgba(99,102,241,0.22);border-color:rgba(99,102,241,0.4);color:#a5b4fc}
    [data-theme="light"] .hub-back-btn{background:#e8eaf6;color:#4338ca;border-color:#c7d2fe}
    [data-theme="light"] .hub-back-btn:hover{background:#dde0f5;border-color:#a5b4fc}
    /* theme toggle btn — matches shared React component */
    .theme-toggle-btn{display:flex;align-items:center;justify-content:center;width:38px;height:38px;padding:0;border-radius:50%;border:1px solid var(--border);background:var(--bg-card);color:var(--text-base);cursor:pointer;transition:border-color 0.15s,box-shadow 0.15s;flex-shrink:0}
    .theme-toggle-btn:hover{border-color:rgba(99,102,241,0.5);box-shadow:0 0 0 3px rgba(99,102,241,0.1)}
    /* content */
    .content{display:flex;align-items:center;justify-content:center;padding:3rem 2rem;min-height:calc(100vh - 73px)}
    .card{background:var(--bg-card);border:1px solid var(--border);border-radius:16px;padding:2rem 2.5rem;max-width:480px;width:100%}
    .badge{display:inline-flex;align-items:center;gap:0.4rem;background:#1a3a2a;border:1px solid rgba(0,255,136,0.3);color:#4ade80;font-size:0.72rem;font-weight:700;padding:0.3rem 0.8rem;border-radius:999px;letter-spacing:0.06em;margin-bottom:1.5rem}
    .dot{width:7px;height:7px;border-radius:50%;background:#4ade80;animation:pulse 2s ease-in-out infinite}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
    h1{font-size:1.5rem;font-weight:700;letter-spacing:-0.02em;margin-bottom:0.4rem;color:var(--text-base)}
    .sub{color:var(--text-muted);font-size:0.82rem;margin-bottom:1.75rem}
    .divider{border:none;border-top:1px solid var(--border);margin:1.25rem 0}
    .row{display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;padding:0.3rem 0}
    .label{color:var(--text-muted)}
    .val{color:var(--text-base);font-weight:600}
    .endpoints{margin-top:1.5rem}
    .ep-title{font-size:0.62rem;letter-spacing:0.12em;text-transform:uppercase;color:var(--text-dim);margin-bottom:0.75rem}
    .ep{display:flex;align-items:baseline;gap:0.6rem;padding:0.4rem 0;border-bottom:1px solid var(--border)}
    .ep:last-child{border-bottom:none}
    .method{font-size:0.65rem;font-weight:700;padding:0.15rem 0.45rem;border-radius:4px;min-width:42px;text-align:center}
    .post{background:rgba(59,130,246,0.12);color:#60a5fa;border:1px solid rgba(59,130,246,0.25)}
    .get{background:rgba(34,197,94,0.10);color:#4ade80;border:1px solid rgba(34,197,94,0.2)}
    .delete{background:rgba(239,68,68,0.10);color:#f87171;border:1px solid rgba(239,68,68,0.2)}
    .path{color:var(--text-base);font-size:0.75rem}
    .desc{color:var(--text-dim);font-size:0.68rem;margin-left:auto}
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-left">
      <div class="hub-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="2" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/>
          <path d="M12 8v4M5 16l7-4M19 16l-7-4"/>
        </svg>
      </div>
      <div class="topbar-text">
        <span class="topbar-title">API Gateway</span>
        <span class="topbar-sub">observability-agent-service · :${config.port}</span>
      </div>
    </div>
    <div class="topbar-right">
      <a href="http://localhost:4000" class="hub-back-btn" title="Back to Hub">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="2" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/>
          <path d="M12 8v4M5 16l7-4M19 16l-7-4"/>
        </svg>
        <span>Hub</span>
      </a>
      <button id="theme-btn" class="theme-toggle-btn" aria-label="Toggle theme">
        <svg id="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        <svg id="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" style="display:none"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
      </button>
    </div>
  </header>
  <script>
    (function(){
      var html=document.documentElement,btn=document.getElementById('theme-btn'),moon=document.getElementById('icon-moon'),sun=document.getElementById('icon-sun');
      var t=localStorage.getItem('theme')||'dark';
      html.setAttribute('data-theme',t);
      if(t==='dark'){moon.style.display='none';sun.style.display=''}
      btn.addEventListener('click',function(){
        var cur=html.getAttribute('data-theme');
        var next=cur==='dark'?'light':'dark';
        html.setAttribute('data-theme',next);
        localStorage.setItem('theme',next);
        if(next==='dark'){moon.style.display='none';sun.style.display=''}
        else{moon.style.display='';sun.style.display='none'}
      });
    })();
  </script>
  <div class="content">
    <div class="card">
      <div class="badge"><span class="dot"></span> RUNNING</div>
      <h1>API Gateway</h1>
      <p class="sub">Single entry point for all frontend apps</p>
      <div class="row"><span class="label">Uptime</span><span class="val">${uptimeSec}s</span></div>
      <div class="row"><span class="label">Agent service</span><span class="val">${config.agentServiceUrl}</span></div>
      <div class="row"><span class="label">CORS origin</span><span class="val">${corsOrigin}</span></div>
      <hr class="divider" />
      <div class="endpoints">
        <div class="ep-title">Endpoints</div>
        <div class="ep"><span class="method post">POST</span><span class="path">/task</span><span class="desc">Submit task</span></div>
        <div class="ep"><span class="method get">GET</span><span class="path">/tasks</span><span class="desc">List tasks</span></div>
        <div class="ep"><span class="method get">GET</span><span class="path">/tasks/:id</span><span class="desc">Poll task</span></div>
        <div class="ep"><span class="method get">GET</span><span class="path">/tasks/:id/conversation</span><span class="desc">Conversation</span></div>
        <div class="ep"><span class="method get">GET</span><span class="path">/health</span><span class="desc">Health check</span></div>
        <div class="ep"><span class="method delete">DELETE</span><span class="path">/cache</span><span class="desc">Flush cache</span></div>
      </div>
    </div>
  </div>
</body>
</html>`);
    });

    this.use("/", createTaskRoutes(taskController));
    this.use("/", createHealthRoutes(healthController));
    this.setErrorHandler(createErrorHandler());
  };
}

const port = Number(config.port);
const observabilityAgent = new ObservabilityAgentGateway();
const server = observabilityAgent.listen(port, () => {
  logger.info("observability-agent listening", { port, current: "boot", next: "proxy-to-agent-service" });
});

let isShuttingDown = false;

const shutdown = async (signal: string): Promise<void> => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info("graceful shutdown initiated", { signal, current: "shutdown", next: "close-http" });

  const shutdownTimeoutMs = Number(config.shutdownTimeoutMs);
  const timeout = setTimeout(() => {
    logger.error("shutdown timeout exceeded, forcing exit");
    process.exit(1);
  }, shutdownTimeoutMs);

  try {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    logger.info("http server closed");
    clearTimeout(timeout);
    process.exit(0);
  } catch (err) {
    logger.error("error during shutdown", { err: err instanceof Error ? err.message : String(err) });
    clearTimeout(timeout);
    process.exit(1);
  }
};

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => void shutdown(signal));
}

export const createApp = (): ReturnType<ObservabilityAgentGateway["createApp"]> =>
  observabilityAgent.createApp();
