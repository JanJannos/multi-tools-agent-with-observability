import { existsSync, readFileSync } from "node:fs";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Redis from "ioredis";
import { Pool } from "pg";

const configPaths = (file: string): string[] => {
  const __dir = path.dirname(fileURLToPath(import.meta.url));
  return [
    path.resolve(process.cwd(), `config/${file}`),
    path.resolve(__dir, `../../../../../config/${file}`),
  ];
};

const readYaml = (file: string): Record<string, unknown> => {
  for (const p of configPaths(file)) {
    try {
      const raw = readFileSync(p, "utf8");
      const result: Record<string, unknown> = {};
      raw.split("\n").forEach((line) => {
        const m = line.match(/^(\s*)(\w[\w.]*)\s*:\s*(.+)?/);
        if (m) result[m[2]] = m[3]?.trim() ?? "";
      });
      return result;
    } catch {}
  }
  return {};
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

const resolveUiConfig = (): { theme: string; themeStorageKey: string; fetchTimeoutMs: number } => {
  for (const p of configPaths("ui.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const theme = raw.match(/^\s*theme\s*:\s*(\S+)/m)?.[1];
      const themeStorageKey = raw.match(/^\s*themeStorageKey\s*:\s*(\S+)/m)?.[1];
      const fetchTimeoutMs = raw.match(/^\s*fetchTimeoutMs\s*:\s*(\d+)/m)?.[1];
      if (!theme || !themeStorageKey || !fetchTimeoutMs) throw new Error("missing ui.yaml keys");
      return { theme: process.env.UI_THEME ?? theme, themeStorageKey, fetchTimeoutMs: Number(fetchTimeoutMs) };
    } catch {}
  }
  throw new Error("config/ui.yaml not found or missing required keys");
};

const resolveApiConfig = (): {
  redisKeysMaxSubset: number; redisListMaxRange: number; redisZsetMaxRange: number;
  redisMaxRetriesPerRequest: number; pgDefaultLimit: number; pgMaxLimit: number; pgDefaultOffset: number;
} => {
  for (const p of configPaths("api.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const n = (key: string) => {
        const m = raw.match(new RegExp(`^\\s*${key}\\s*:\\s*(\\d+)`, "m"));
        if (!m) throw new Error(`missing api.yaml key: ${key}`);
        return Number(m[1]);
      };
      return {
        redisKeysMaxSubset: n("keysMaxSubset"),
        redisListMaxRange: n("listMaxRange"),
        redisZsetMaxRange: n("zsetMaxRange"),
        redisMaxRetriesPerRequest: n("maxRetriesPerRequest"),
        pgDefaultLimit: n("defaultLimit"),
        pgMaxLimit: n("maxLimit"),
        pgDefaultOffset: n("defaultOffset"),
      };
    } catch {}
  }
  throw new Error("config/api.yaml not found or missing required keys");
};

const resolveConnections = (): { redisUrl: string; postgresUrl: string; backendUrl: string; agentConsoleUrl: string } => {
  for (const p of configPaths("connections.yaml")) {
    try {
      const raw = readFileSync(p, "utf8");
      const s = (key: string) => {
        const m = raw.match(new RegExp(`^\\s*${key}\\s*:\\s*(.+)`, "m"));
        if (!m) throw new Error(`missing connections.yaml key: ${key}`);
        return m[1].trim();
      };
      return {
        redisUrl: process.env.REDIS_URL ?? s("url"),
        postgresUrl: process.env.POSTGRES_URL ?? s("url"),
        backendUrl: process.env.BACKEND_URL ?? s("backendUrl"),
        agentConsoleUrl: process.env.AGENT_CONSOLE_URL ?? s("agentConsoleUrl"),
      };
    } catch {}
  }
  throw new Error("config/connections.yaml not found or missing required keys");
};

const port = resolvePort("health-dashboard");
const uiConfig = resolveUiConfig();
const apiConfig = resolveApiConfig();
const conn = resolveConnections();

const redis = new Redis(conn.redisUrl, {
  maxRetriesPerRequest: apiConfig.redisMaxRetriesPerRequest,
  lazyConnect: true,
  enableOfflineQueue: false,
});
const pgPool = new Pool({ connectionString: conn.postgresUrl });

const resolveStaticDist = (): string => {
  if (process.env.STATIC_DIST) return path.resolve(process.env.STATIC_DIST);
  const candidates = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
    path.resolve(process.cwd(), "dist"),
    path.resolve(process.cwd(), "services/frontend/health-dashboard/dist"),
  ];
  const match = candidates.find((dir) => existsSync(path.join(dir, "index.html")));
  if (!match) throw new Error(`Static dist not found. Tried: ${candidates.join(", ")}`);
  return match;
};

const app = express();
app.use(express.json());

const timeout = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
const safeFetch = async (url: string): Promise<{ ok: boolean; data?: unknown }> => {
  try {
    const resp = await Promise.race([fetch(url), timeout(uiConfig.fetchTimeoutMs)]) as Response;
    if (!resp.ok) return { ok: false };
    try { return { ok: true, data: await resp.json() }; } catch { return { ok: true }; }
  } catch { return { ok: false }; }
};

app.get("/api/health", async (_req, res) => {
  const [backendResult, consoleResult] = await Promise.all([
    safeFetch(`${conn.backendUrl}/health`),
    safeFetch(`${conn.agentConsoleUrl}/`).then(r => ({ ok: r.ok })),
  ]);

  const backendHealth = backendResult.data as {
    status: string; services: Record<string, string>;
    model?: string; models?: string[]; uptime_seconds?: number; provider?: string;
  } | undefined;

  const services: Record<string, string> = backendHealth?.services ?? {};
  if (!backendResult.ok) services["observability-agent-service"] = "unreachable";
  services["agent-console-service"] = consoleResult.ok ? "reachable" : "unreachable";
  services["health-dashboard"] = "reachable";

  const allUp = Object.values(services).every((s) => s === "reachable");
  res.json({
    status: backendHealth?.status ?? (backendResult.ok ? "ok" : "degraded"),
    services,
    model: backendHealth?.model ?? null,
    models: backendHealth?.models ?? [],
    provider: backendHealth?.provider ?? null,
    uptime_seconds: backendHealth?.uptime_seconds ?? null,
    checked_at: new Date().toISOString(),
    overall: allUp ? "ok" : "degraded",
  });
});

app.get("/api/redis/info", async (_req, res) => {
  try {
    const raw = await redis.info();
    const parsed: Record<string, string> = {};
    raw.split("\n").forEach(line => {
      if (line.startsWith("#") || !line.includes(":")) return;
      const [k, v] = line.split(":").map(s => s.trim());
      if (k) parsed[k] = v ?? "";
    });
    res.json({ raw: parsed });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.get("/api/redis/keys", async (req, res) => {
  try {
    const pattern = String(req.query.pattern ?? "*");
    const keys = await redis.keys(pattern);
    const subset = keys.slice(0, apiConfig.redisKeysMaxSubset);
    const types = await Promise.all(subset.map(k => redis.type(k)));
    const ttls = await Promise.all(subset.map(k => redis.ttl(k)));
    res.json({
      keys: subset.map((k, i) => ({ key: k, type: types[i], ttl: ttls[i] })),
      total: keys.length,
    });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.get("/api/redis/key/:key", async (req, res) => {
  try {
    const key = req.params.key;
    const [type, ttl] = await Promise.all([redis.type(key), redis.ttl(key)]);
    let value: unknown = null;
    if (type === "string") value = await redis.get(key);
    else if (type === "list") value = await redis.lrange(key, 0, apiConfig.redisListMaxRange);
    else if (type === "hash") value = await redis.hgetall(key);
    else if (type === "set") value = await redis.smembers(key);
    else if (type === "zset") value = await redis.zrange(key, 0, apiConfig.redisZsetMaxRange, "WITHSCORES");
    res.json({ key, type, ttl, value });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.delete("/api/redis/key/:key", async (req, res) => {
  try {
    await redis.del(req.params.key);
    res.json({ deleted: true });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.get("/api/pg/tables", async (_req, res) => {
  try {
    const result = await pgPool.query(`
      SELECT
        t.table_name,
        pg_size_pretty(pg_total_relation_size(quote_ident(t.table_name))) AS size,
        (SELECT COUNT(*) FROM information_schema.columns c
         WHERE c.table_name = t.table_name AND c.table_schema = 'public') AS columns,
        (SELECT reltuples::bigint FROM pg_class WHERE relname = t.table_name) AS approx_rows
      FROM information_schema.tables t
      WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      ORDER BY t.table_name
    `);
    res.json({ tables: result.rows });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.get("/api/pg/table/:name", async (req, res) => {
  try {
    const name = req.params.name.replace(/[^a-zA-Z0-9_]/g, "");
    const limit = Math.min(Number(req.query.limit ?? apiConfig.pgDefaultLimit), apiConfig.pgMaxLimit);
    const offset = Number(req.query.offset ?? apiConfig.pgDefaultOffset);
    const [data, count, cols] = await Promise.all([
      pgPool.query(`SELECT * FROM "${name}" LIMIT $1 OFFSET $2`, [limit, offset]),
      pgPool.query(`SELECT COUNT(*) AS total FROM "${name}"`),
      pgPool.query(
        `SELECT column_name, data_type FROM information_schema.columns
         WHERE table_name = $1 AND table_schema = 'public'
         ORDER BY ordinal_position`,
        [name],
      ),
    ]);
    res.json({ rows: data.rows, columns: cols.rows, total: Number(count.rows[0].total), limit, offset });
  } catch (e) { res.status(500).json({ error: String(e) }); }
});

app.post("/api/pg/query", async (req, res) => {
  try {
    const { sql } = req.body as { sql: string };
    if (!sql?.trim()) return res.status(400).json({ error: "sql required" });
    const clean = sql.trim().toLowerCase();
    if (!clean.startsWith("select") && !clean.startsWith("with") && !clean.startsWith("explain")) {
      return res.status(400).json({ error: "Only SELECT / WITH / EXPLAIN queries are allowed" });
    }
    const result = await pgPool.query(sql);
    res.json({ rows: result.rows, rowCount: result.rowCount });
  } catch (e) { res.status(500).json({ error: String(e) }); }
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
    level: "info", service: "health-dashboard",
    message: "health-dashboard listening", port, ts: new Date().toISOString(),
  }));
});
