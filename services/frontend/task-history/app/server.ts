import { existsSync, readFileSync } from "node:fs";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const configPaths = (file: string): string[] => {
  const __dir = path.dirname(fileURLToPath(import.meta.url));
  return [
    path.resolve(process.cwd(), `config/${file}`),
    path.resolve(__dir, `../../../../../config/${file}`),
  ];
};

const resolvePort = (key: string): number => {
  if (process.env.PORT) return Number(process.env.PORT);
  for (const p of configPaths("ports.yaml")) {
    try {
      const m = readFileSync(p, "utf8").match(new RegExp(`^\\s*${key}\\s*:\\s*(\\d+)`, "m"));
      if (m) return Number(m[1]);
    } catch {}
  }
  throw new Error(`config/ports.yaml missing key: ${key}`);
};

const resolveUiConfig = (): { theme: string; themeStorageKey: string; fetchTimeoutMs: number; taskDeadlineMs: number } => {
  for (const p of configPaths("ui.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const theme = raw.match(/^\s*theme\s*:\s*(\S+)/m)?.[1];
      const themeStorageKey = raw.match(/^\s*themeStorageKey\s*:\s*(\S+)/m)?.[1];
      const fetchTimeoutMs = raw.match(/^\s*fetchTimeoutMs\s*:\s*(\d+)/m)?.[1];
      const taskDeadlineMs = raw.match(/^\s*taskDeadlineMs\s*:\s*(\d+)/m)?.[1];
      if (!theme || !themeStorageKey || !fetchTimeoutMs || !taskDeadlineMs) throw new Error("missing ui.yaml keys");
      return { theme: process.env.UI_THEME ?? theme, themeStorageKey, fetchTimeoutMs: Number(fetchTimeoutMs), taskDeadlineMs: Number(taskDeadlineMs) };
    } catch {}
  }
  throw new Error("config/ui.yaml not found or missing required keys");
};

const resolveConnections = (): { backendUrl: string } => {
  for (const p of configPaths("connections.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const backendUrl = raw.match(/^\s*backendUrl\s*:\s*(.+)/m)?.[1]?.trim();
      if (!backendUrl) throw new Error("missing connections.yaml backendUrl");
      return { backendUrl: process.env.BACKEND_URL ?? backendUrl };
    } catch {}
  }
  throw new Error("config/connections.yaml not found or missing backendUrl");
};

const resolveApiConfig = (): { pgDefaultLimit: number; pgDefaultOffset: number } => {
  for (const p of configPaths("api.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const pgDefaultLimit = raw.match(/^\s*defaultLimit\s*:\s*(\d+)/m)?.[1];
      const pgDefaultOffset = raw.match(/^\s*defaultOffset\s*:\s*(\d+)/m)?.[1];
      if (!pgDefaultLimit || !pgDefaultOffset) throw new Error("missing api.yaml keys");
      return { pgDefaultLimit: Number(pgDefaultLimit), pgDefaultOffset: Number(pgDefaultOffset) };
    } catch {}
  }
  throw new Error("config/api.yaml not found or missing required keys");
};

const port = resolvePort("task-history");
const uiConfig = resolveUiConfig();
const conn = resolveConnections();
const apiConfig = resolveApiConfig();

const resolveStaticDist = (): string => {
  if (process.env.STATIC_DIST) return path.resolve(process.env.STATIC_DIST);
  const candidates = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
    path.resolve(process.cwd(), "dist"),
    path.resolve(process.cwd(), "services/frontend/task-history/dist"),
  ];
  const match = candidates.find((dir) => existsSync(path.join(dir, "index.html")));
  if (!match) throw new Error(`Static dist not found. Tried: ${candidates.join(", ")}`);
  return match;
};

const app = express();

const timeout = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));

app.get("/api/tasks", async (req, res) => {
  try {
    const limit = req.query.limit ?? apiConfig.pgDefaultLimit;
    const offset = req.query.offset ?? apiConfig.pgDefaultOffset;
    const resp = await Promise.race([
      fetch(`${conn.backendUrl}/tasks?limit=${limit}&offset=${offset}`),
      timeout(uiConfig.fetchTimeoutMs),
    ]) as Response;
    if (!resp.ok) {
      res.status(resp.status).json({ error: `Backend error ${resp.status}` });
      return;
    }
    const data = await resp.json();
    res.json(Array.isArray(data) ? data : []);
  } catch (err) {
    res.status(502).json({ error: "backend unreachable" });
  }
});

app.get("/api/tasks/:task_id", async (req, res) => {
  try {
    const resp = await Promise.race([
      fetch(`${conn.backendUrl}/tasks/${req.params.task_id}`),
      timeout(uiConfig.fetchTimeoutMs),
    ]) as Response;
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch {
    res.status(502).json({ error: "backend unreachable" });
  }
});

const staticDist = resolveStaticDist();
app.use(express.static(staticDist));
app.get("*", (_req, res) => {
  const configScript = `<script>window.__UI_CONFIG__=${JSON.stringify(uiConfig)}</script>`;
  const html = readFileSync(path.join(staticDist, "index.html"), "utf8")
    .replace(/<html([^>]*)>/, `<html$1 data-theme="${uiConfig.theme}">`)
    .replace("</head>", `${configScript}</head>`);
  res.setHeader("Content-Type", "text/html").send(html);
});

app.listen(port, () => {
  console.log(JSON.stringify({
    level: "info",
    service: "task-history",
    message: "task-history listening",
    port,
    ts: new Date().toISOString(),
  }));
});
