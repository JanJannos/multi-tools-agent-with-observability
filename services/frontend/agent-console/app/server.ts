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

const resolveUiConfig = (): { theme: string; themeStorageKey: string; taskDeadlineMs: number } => {
  for (const p of configPaths("ui.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const theme = raw.match(/^\s*theme\s*:\s*(\S+)/m)?.[1];
      const themeStorageKey = raw.match(/^\s*themeStorageKey\s*:\s*(\S+)/m)?.[1];
      const taskDeadlineMs = raw.match(/^\s*taskDeadlineMs\s*:\s*(\d+)/m)?.[1];
      if (!theme || !themeStorageKey || !taskDeadlineMs) throw new Error("missing ui.yaml keys");
      return { theme: process.env.UI_THEME ?? theme, themeStorageKey, taskDeadlineMs: Number(taskDeadlineMs) };
    } catch {}
  }
  throw new Error("config/ui.yaml not found or missing required keys");
};

const port = resolvePort("agent-console");
const uiConfig = resolveUiConfig();

const resolveStaticDist = (): string => {
  if (process.env.STATIC_DIST) return path.resolve(process.env.STATIC_DIST);

  const candidates = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
    path.resolve(process.cwd(), "dist"),
    path.resolve(process.cwd(), "services/frontend/agent-console/dist"),
  ];

  const match = candidates.find((dir) => existsSync(path.join(dir, "index.html")));
  if (!match) {
    throw new Error(`Static dist not found. Tried: ${candidates.join(", ")}`);
  }
  return match;
};

const staticDist = resolveStaticDist();

const app = express();
app.use(express.static(staticDist));
app.get("*", (_req, res) => {
  const configScript = `<script>window.__UI_CONFIG__=${JSON.stringify(uiConfig)}</script>`;
  const html = readFileSync(path.join(staticDist, "index.html"), "utf8")
    .replace(/<html([^>]*)>/, `<html$1 data-theme="${uiConfig.theme}">`)
    .replace("</head>", `${configScript}</head>`);
  res.setHeader("Content-Type", "text/html").send(html);
});

app.listen(port, () => {
  console.log(
    JSON.stringify({
      level: "info",
      service: "agent-console-service",
      message: "agent-console-service listening",
      port,
      staticDist,
      ts: new Date().toISOString(),
    }),
  );
});
