# Multi-Tool Agent with Observability — Implementation Plan

---

## Decisions

| Question | Decision | Reason |
|---|---|---|
| Architecture | Monolith API + compose services | Assignment says single Docker container; clean separation via compose |
| Framework | **LangGraph.js** + custom Ollama node | The agent loop IS a graph; LangGraph models it cleanly; we own text parsing for local model |
| LLM | **Ollama — `qwen2.5:7b`** | No API key required, runs on CPU, best instruction/ReAct compliance locally |
| Task storage | **PostgreSQL** | Persistent, queryable, proper JSONB for traces; satisfies the "queryable log" requirement |
| Bonus product DB | **SQLite** (inside api container) | Self-contained, zero extra service; only used by `database_query` tool |
| Cache | **Redis** | Deduplicate tool calls (weather TTL 10min, calculator forever); prevents hammering free APIs |
| Language | **Node.js / TypeScript** | Per requirement |
| Frontend | **Vite + React** (bonus) | Served as static files from Express; no extra service |

---

## Docker Compose Services

```
┌─────────────────────────────────────────────────────────────────────┐
│                          docker-compose                             │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │                      api  :3000                              │  │
│  │                                                              │  │
│  │   Express                                                    │  │
│  │     └── TaskController                                       │  │
│  │           └── AgentService (LangGraph StateGraph)            │  │
│  │                 ├── agent node  (OllamaClient + ReactParser) │  │
│  │                 └── tool node   (ToolRegistry)               │  │
│  │                       ├── calculator                         │  │
│  │                       ├── weather                            │  │
│  │                       ├── web_search                         │  │
│  │                       ├── unit_converter                     │  │
│  │                       └── database_query (bonus)             │  │
│  └──────────────────────────────────────────────────────────────┘  │
│       │ HTTP/11434    │ pg/5432       │ redis/6379                  │
│       ▼               ▼               ▼                             │
│  ┌─────────┐  ┌──────────────┐  ┌──────────┐                      │
│  │ ollama  │  │  postgres    │  │  redis   │                      │
│  │qwen2.5  │  │  tasks       │  │  cache   │                      │
│  │  :7b    │  │  trace_steps │  │  TTL     │                      │
│  └─────────┘  └──────────────┘  └──────────┘                      │
└─────────────────────────────────────────────────────────────────────┘
```

| Service | Image | Port | Role | Persists? |
|---|---|---|---|---|
| `api` | custom build | 3000 | Express REST + LangGraph agent | — |
| `ollama` | `ollama/ollama:latest` | 11434 | Local LLM, serves `qwen2.5:7b` | ✅ named volume |
| `postgres` | `postgres:16-alpine` | 5432 | Task + trace storage | ✅ named volume |
| `redis` | `redis:7-alpine` | 6379 | Tool result cache | ✅ named volume |

---

## docker-compose.yml

```yaml
version: "3.9"

services:
  api:
    build: .
    ports:
      - "3000:3000"
    env_file: .env
    environment:
      OLLAMA_BASE_URL: http://ollama:11434
      POSTGRES_URL: postgresql://agent:agent@postgres:5432/agentdb
      REDIS_URL: redis://redis:6379
    depends_on:
      ollama:   { condition: service_healthy }
      postgres: { condition: service_healthy }
      redis:    { condition: service_healthy }
    volumes:
      - ./data:/app/data        # SQLite file for database_query bonus tool
    restart: unless-stopped

  ollama:
    image: ollama/ollama:latest
    ports:
      - "11434:11434"
    volumes:
      - ollama_models:/root/.ollama
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:11434/api/tags"]
      interval: 10s
      retries: 15
    entrypoint: ["/bin/sh", "-c",
      "ollama serve & sleep 8 && ollama pull qwen2.5:7b && wait"]
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: agent
      POSTGRES_PASSWORD: agent
      POSTGRES_DB: agentdb
    ports:
      - "5432:5432"
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./src/db/migrations.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U agent -d agentdb"]
      interval: 5s
      retries: 10
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 5
    restart: unless-stopped

volumes:
  ollama_models:    # ~4.7GB — persisted so restart is instant
  pg_data:
  redis_data:
```

---

## The Agent Loop (LangGraph)

The PDF's loop is literally a graph:

```
Task
 ↓
[agent node]  ← reasons, decides next action
 ↓
[tool node]   ← executes the tool
 ↓
Observation   ← result fed back into state
 ↓
[agent node]  ← reasons again
 ↓
 ... repeat ...
 ↓
Final Answer  → END
```

LangGraph's `StateGraph` models this exactly: 2 nodes + 1 conditional edge.

```typescript
// src/agent/graph.ts
import { StateGraph, END } from "@langchain/langgraph";

interface AgentState {
  taskId:   string;
  input:    string;
  messages: OllamaMessage[];   // full conversation history
  steps:    TraceStep[];       // accumulates for the trace response
  answer:   string | null;
}

const graph = new StateGraph<AgentState>({
  channels: {
    taskId:   null,
    input:    null,
    messages: { reducer: (a, b) => [...a, ...b] },  // append-only
    steps:    { reducer: (a, b) => [...a, ...b] },
    answer:   null,
  }
});

graph.addNode("agent", agentNode);   // calls Ollama, parses ReAct output
graph.addNode("tools", toolNode);    // executes the chosen tool

graph.setEntryPoint("agent");

graph.addConditionalEdges("agent", (state) => {
  const last = state.steps.at(-1);
  if (last?.type === "final") return END;
  if (last?.toolName)         return "tools";
  return "agent";   // off-format — nudge
});

graph.addEdge("tools", "agent");    // always loop back after tool use

export const compiledGraph = graph.compile();
```

### Agent Node — Ollama + ReAct parsing

```typescript
// src/agent/nodes/agentNode.ts
export async function agentNode(state: AgentState): Promise<Partial<AgentState>> {
  const response = await ollamaClient.chat(state.messages);
  const parsed   = parseReAct(response.content);

  const step: TraceStep = {
    stepIndex: state.steps.length,
    type:      parsed.finalAnswer ? "final" : "tool_call",
    reasoning: parsed.thought,
    toolName:  parsed.action,
    toolArgs:  parsed.actionInput,
    result:    parsed.finalAnswer ?? null,
    timestamp: new Date().toISOString(),
  };

  await traceRepo.save(state.taskId, step);

  return {
    messages: [{ role: "assistant", content: response.content }],
    steps:    [step],
    answer:   parsed.finalAnswer ?? null,
  };
}
```

### Tool Node — executes, caches, observes

```typescript
// src/agent/nodes/toolNode.ts
export async function toolNode(state: AgentState): Promise<Partial<AgentState>> {
  const lastStep = state.steps.at(-1)!;
  const result   = await registry.execute(lastStep.toolName!, lastStep.toolArgs, state.taskId);

  return {
    messages: [{ role: "user", content: `Observation: ${result}` }],
  };
}
```

### ReAct Parser

```typescript
// src/agent/ReactParser.ts
export function parseReAct(text: string): ParsedStep {
  return {
    thought:     text.match(/Thought:\s*(.+?)(?=Action:|Final Answer:|$)/s)?.[1]?.trim(),
    action:      text.match(/Action:\s*(\w+)/)?.[1],
    actionInput: safeJsonParse(text.match(/Action Input:\s*(\{[\s\S]*?\})/)?.[1]),
    finalAnswer: text.match(/Final Answer:\s*([\s\S]+)/)?.[1]?.trim(),
  };
}
```

### System Prompt (injected with tool descriptions)

```
You are a helpful AI assistant that solves tasks step by step using tools.

You have access to the following tools:
{toolDescriptions}

ALWAYS use this EXACT format:
Thought: <your reasoning about what to do next>
Action: <tool_name>
Action Input: <valid JSON object>

After receiving an Observation, continue with Thought/Action or end with:
Final Answer: <your complete response to the user>

Rules:
- Action Input MUST be valid JSON
- Only use tool names from the list above
- Never fabricate observations
```

---

## Required API Endpoints (from PDF)

### `POST /task`
```json
// Request
{ "task": "What is 144 * 33, and what's the weather in Tel Aviv?" }

// Response
{
  "task_id": "3fa85f64-...",
  "status": "completed",
  "answer": "144 × 33 = 4,752. Tel Aviv: 29°C, clear sky, humidity 58%.",
  "latency_ms": 6840,
  "tokens": { "prompt": 480, "completion": 130 },
  "trace": [
    {
      "step": 0,
      "type": "tool_call",
      "reasoning": "I need to calculate 144 * 33.",
      "tool": "calculator",
      "args": { "expression": "144 * 33" },
      "result": "4752",
      "cached": false,
      "duration_ms": 12
    },
    {
      "step": 1,
      "type": "tool_call",
      "reasoning": "Now I need the weather in Tel Aviv.",
      "tool": "weather",
      "args": { "city": "Tel Aviv" },
      "result": "29°C, clear sky, humidity 58%",
      "cached": false,
      "duration_ms": 310
    },
    {
      "step": 2,
      "type": "final",
      "reasoning": "I have everything I need.",
      "result": "144 × 33 = 4,752. Tel Aviv: 29°C, clear sky."
    }
  ]
}
```

### `GET /tasks/:task_id`
Returns the same shape above, loaded from PostgreSQL.

### `GET /health`
```json
{
  "status": "ok",
  "services": {
    "ollama": "reachable",
    "postgres": "reachable",
    "redis": "reachable"
  },
  "model": "qwen2.5:7b",
  "uptime_seconds": 284
}
```

---

## Required Tools (from PDF)

All implemented as real functions — no mocks.

### `calculator`
```typescript
import { evaluate } from "mathjs";  // safe, no eval()
execute: async ({ expression }) => String(evaluate(String(expression)))
```

### `weather`
```typescript
// OpenWeatherMap free tier — OPENWEATHER_API_KEY in .env
execute: async ({ city }) => {
  const res = await fetch(
    `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${KEY}&units=metric`
  );
  const d = await res.json();
  return `${d.main.temp}°C, ${d.weather[0].description}, humidity ${d.main.humidity}%`;
}
```

### `web_search`
```typescript
// Tavily free tier (built for LLM agents) — TAVILY_API_KEY in .env
execute: async ({ query }) => {
  const res  = await fetch("https://api.tavily.com/search", {
    method: "POST",
    body: JSON.stringify({ api_key: KEY, query, max_results: 3 }),
  });
  const data = await res.json();
  return data.results.map((r: any) => `${r.title}: ${r.content}`).join("\n\n");
}
```

### `unit_converter`
```typescript
import convert from "convert-units";  // pure function, no API
execute: async ({ value, from, to }) =>
  `${value} ${from} = ${convert(Number(value)).from(from).to(to)} ${to}`
```

### `database_query` (bonus)
```typescript
// SELECT-only against the seeded SQLite product catalog
execute: async ({ sql }) => {
  const query = String(sql).trim();
  if (!query.toUpperCase().startsWith("SELECT")) throw new Error("Only SELECT allowed");
  return JSON.stringify(db.prepare(query).all(), null, 2);
}
```

---

## Extending Tools in the Future

Every tool implements one interface:

```typescript
export interface ToolDefinition {
  name:        string;  // matched against "Action: <name>"
  description: string;  // shown to the LLM in the system prompt
  parameters:  string;  // plain-English param description for the LLM
  execute(args: Record<string, unknown>): Promise<string>;
}
```

Adding a new tool = **one file + one line**:

```typescript
// src/tools/myNewTool.tool.ts  ← create this
// src/app.ts
registry.register(myNewTool);  // ← add this
```

The description auto-propagates into the system prompt. Zero other changes.

---

## Redis Caching per Tool

```typescript
const CACHE_TTL: Record<string, number | null> = {
  calculator:     null,   // forever — math doesn't change
  unit_converter: null,   // forever
  weather:        600,    // 10 minutes
  web_search:     300,    // 5 minutes
  database_query: 60,     // 1 minute
};
```

Cache key: `tool:<name>:<sha256(JSON.stringify(args))>`

---

## Database Schema

```sql
-- src/db/migrations.sql — auto-run by postgres on first boot

CREATE TABLE tasks (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt            TEXT        NOT NULL,
  status            TEXT        NOT NULL DEFAULT 'running',  -- running | completed | failed
  answer            TEXT,
  error             TEXT,
  latency_ms        INTEGER,
  prompt_tokens     INTEGER,
  completion_tokens INTEGER,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at      TIMESTAMPTZ
);

CREATE INDEX idx_tasks_created ON tasks(created_at DESC);

CREATE TABLE trace_steps (
  id          SERIAL      PRIMARY KEY,
  task_id     UUID        NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  step_index  INTEGER     NOT NULL,
  type        TEXT        NOT NULL,   -- tool_call | final | error
  reasoning   TEXT,
  tool_name   TEXT,
  tool_args   JSONB,
  tool_result TEXT,
  cached      BOOLEAN     NOT NULL DEFAULT FALSE,
  duration_ms INTEGER,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_trace_task ON trace_steps(task_id, step_index);
```

SQLite (bonus `database_query` tool, seeded at startup):
```sql
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price REAL, stock INTEGER);
CREATE TABLE orders   (id INTEGER PRIMARY KEY, product_id INTEGER, quantity INTEGER, status TEXT, created_at TEXT);
```

---

## Project Structure

```
multi-tool-agent/
├── src/
│   ├── api/
│   │   ├── routes/
│   │   │   ├── task.routes.ts       # POST /task, GET /tasks/:id
│   │   │   └── health.routes.ts     # GET /health
│   │   └── middleware/
│   │       └── errorHandler.ts
│   ├── agent/
│   │   ├── graph.ts                 # LangGraph StateGraph definition
│   │   ├── nodes/
│   │   │   ├── agentNode.ts         # Ollama call + ReAct parse
│   │   │   └── toolNode.ts          # ToolRegistry execute
│   │   ├── OllamaClient.ts          # HTTP wrapper for Ollama API
│   │   ├── ReactParser.ts           # Thought/Action/Final Answer parser
│   │   └── prompts.ts               # System prompt builder
│   ├── tools/
│   │   ├── ToolRegistry.ts          # register + dispatch + Redis cache
│   │   ├── BaseTool.ts              # ToolDefinition interface
│   │   ├── calculator.tool.ts
│   │   ├── weather.tool.ts
│   │   ├── webSearch.tool.ts
│   │   ├── unitConverter.tool.ts
│   │   └── databaseQuery.tool.ts    # bonus
│   ├── db/
│   │   ├── postgres.ts              # pg Pool singleton
│   │   ├── redis.ts                 # ioredis singleton
│   │   ├── sqlite.ts                # better-sqlite3 (bonus tool only)
│   │   ├── migrations.sql           # mounted into postgres initdb
│   │   ├── TaskRepository.ts
│   │   ├── TraceRepository.ts
│   │   └── seed.ts                  # product catalog seed
│   ├── types/index.ts
│   └── app.ts
├── frontend/                        # bonus: Vite + React
│   └── src/App.tsx
├── tests/
│   └── agent.test.ts                # Vitest — 5+ assertions
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Observability & Logging (from PDF)

Every requirement explicitly stated in the PDF, and how it's satisfied:

| PDF Requirement | Implementation |
|---|---|
| Persist all task results and traces | PostgreSQL `tasks` + `trace_steps` tables |
| Log latency per task | `latency_ms` column on `tasks`, `duration_ms` on `trace_steps` |
| Log token usage per task | `prompt_tokens` + `completion_tokens` on `tasks` (from Ollama response) |
| Retrieve past tasks | `GET /tasks/:task_id` — full task + trace JOIN from Postgres |
| Structured trace of every reasoning step | `trace_steps` row per loop iteration, includes `reasoning`, `tool_name`, `tool_args`, `tool_result` |

---

## Bonus Requirements (from PDF)

| Bonus | Approach |
|---|---|
| `database_query` tool + SQLite product catalog | `databaseQuery.tool.ts` + `seed.ts` — `products` + `orders` tables, SELECT-only |
| Local model — no external API key | Ollama `qwen2.5:7b` as compose service |
| Multi-turn support | `POST /task` accepts optional `previous_task_id`; prior trace loaded from Postgres and prepended as context |
| Test suite — 5+ automated assertions | Vitest in `tests/agent.test.ts` |
| Simple frontend | Vite + React SPA, served from Express `/` |

---

## Bonus: Multi-Turn

```typescript
// POST /task
{
  "task": "Which of those two cities is more expensive to live in?",
  "previous_task_id": "3fa85f64-..."
}
```

Load prior task + trace from Postgres → reconstruct message history → prepend before new prompt. No external memory service needed.

---

## Bonus: Test Suite

```typescript
// tests/agent.test.ts
it("routes math task to calculator tool",          ...)
it("routes weather query to weather tool",         ...)
it("chains two tools in a single task",            ...)
it("every trace step includes reasoning field",    ...)
it("returns graceful error for unknown tool call", ...)
```

---

## `.env.example`

```bash
PORT=3000

# LLM — no key needed
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=qwen2.5:7b

# Databases
POSTGRES_URL=postgresql://agent:agent@postgres:5432/agentdb
REDIS_URL=redis://redis:6379

# External tool APIs (free tiers only)
OPENWEATHER_API_KEY=your_key_here
TAVILY_API_KEY=your_key_here
```

**Only 2 external keys required.** No LLM API key.

---

## Dockerfile

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
RUN npm run build:frontend 2>/dev/null || true

FROM node:22-alpine AS runtime
WORKDIR /app
COPY --from=builder /app/dist         ./dist
COPY --from=builder /app/frontend/dist ./frontend/dist
COPY package*.json ./
RUN npm ci --omit=dev
EXPOSE 3000
CMD ["node", "dist/app.js"]
```

---

## Dependencies

```json
{
  "dependencies": {
    "express": "^4",
    "@langchain/langgraph": "^0.2",
    "pg": "^8",
    "ioredis": "^5",
    "better-sqlite3": "^11",
    "mathjs": "^13",
    "convert-units": "^3",
    "uuid": "^10",
    "dotenv": "^16",
    "zod": "^3"
  },
  "devDependencies": {
    "typescript": "^5",
    "@types/express": "^4",
    "@types/pg": "^8",
    "@types/better-sqlite3": "^7",
    "@types/node": "^22",
    "vitest": "^2",
    "tsx": "^4"
  }
}
```

No `@anthropic-ai/sdk`. No `openai`. No `@langchain/anthropic`. Zero cloud LLM dependencies.

---

## Build Order (5–6 Hours)

| Hour | What to build |
|---|---|
| 0:00–0:30 | Scaffold: TypeScript + Express + `docker-compose.yml` + `.env.example` |
| 0:30–1:00 | `postgres.ts` + `redis.ts` + `migrations.sql` + `GET /health` verifying all 3 deps |
| 1:00–1:30 | `OllamaClient.ts` — smoke test: send a plain prompt, get a response |
| 1:30–2:00 | `ReactParser.ts` + `graph.ts` (LangGraph) + `agentNode` + `toolNode` |
| 2:00–2:45 | `ToolRegistry` + `calculator` + `weather` + `web_search` (real implementations) |
| 2:45–3:15 | `POST /task` + `GET /tasks/:id` + `TaskRepository` + `TraceRepository` |
| 3:15–3:45 | `unit_converter` + `database_query` (bonus) + SQLite seed |
| 3:45–4:15 | README: architecture, setup steps, 5 example tasks with real traces |
| 4:15–4:45 | Vitest test suite — 5 assertions |
| 4:45–5:15 | Vite + React frontend (bonus) |
| 5:15–5:45 | Multi-turn support (bonus) |
| 5:45–6:00 | `docker compose up --build` full end-to-end smoke test, fix anything broken |
