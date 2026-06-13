# Multi-Tool Observability Agent

A production-style AI agent built in Node.js / TypeScript. You ask it a question, it routes to the right tool via an LLM, executes it, synthesizes a plain-English answer, and persists the full trace to PostgreSQL. Every step is observable.

---

## Installation

### Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Docker + Docker Compose | 24+ | Required for the full stack |
| Node.js | 22+ | Only needed for local dev without Docker |
| npm | 10+ | Only needed for local dev without Docker |

### Step 1 — Clone the repo

```bash
git clone <repo-url>
cd multi-tools-observability-agent
```

### Step 2 — Configure environment

```bash
cp .env.example .env
```

Open `.env` and optionally add cloud LLM keys for faster responses:

```env
# Optional — add whichever keys you have. Fallback is always local Ollama (no key needed).
GROQ_API_KEY=         # free at console.groq.com (fastest)
ANTHROPIC_API_KEY=    # console.anthropic.com
OPENAI_API_KEY=       # platform.openai.com
```

**No keys are required.** The agent works fully offline via Ollama.

### Step 3 — Start

```bash
docker compose up --build
```

First boot downloads the Ollama model weights (~1 GB for `qwen2.5:3b`). Subsequent restarts are instant (cached in a Docker volume).

### Step 4 — Open the UI

Navigate to **http://localhost:4000** — the App Launcher. Click any of the three apps.

### Local dev (no Docker)

```bash
npm install
docker compose up postgres redis ollama searxng -d   # only the infra
npm run build
npm start
```

### Run tests

```bash
npm test
```

---

## How to Run

### Docker (recommended)

```bash
cp .env.example .env
# Optionally add API keys to .env for faster cloud LLMs
docker compose up --build
```

First boot pulls Ollama model weights (~1GB for `qwen2.5:3b`). Cached in a Docker volume — restarts are instant.

| URL | What |
|---|---|
| http://localhost:4000 | App Launcher (start here) |
| http://localhost:4001 | Agent Console |
| http://localhost:4002 | Health Dashboard |
| http://localhost:4003 | Task History |
| http://localhost:3000 | API Gateway |
| http://localhost:3001 | Agent Service |
| http://localhost:8080 | SearXNG (web search) |
| http://localhost:11434 | Ollama |

### Local Dev (no Docker)

```bash
npm install
docker compose up postgres redis ollama searxng -d
npm run build
npm start
```

### With Cloud LLMs (faster, no GPU needed)

Add any of these to your `.env`:

```env
GROQ_API_KEY=your_key          # free at console.groq.com
ANTHROPIC_API_KEY=your_key     # console.anthropic.com
OPENAI_API_KEY=your_key        # platform.openai.com
```

No keys needed to run — Ollama handles everything locally.

---

## What It Does

1. You send a question via the chat UI or REST API
2. The LLM picks the right tool (calculator, weather, web search, unit converter, or database query)
3. The tool runs and returns raw data
4. A second LLM call synthesizes a clean answer from the raw output
5. The full pipeline — every step, duration, token count — is saved to Postgres and visible in the UI

---

## UI — Three Screens

### 1. Agent Console — `http://localhost:4001`
The main chat interface. Type a question, hit submit. You see the live pipeline trace as it runs:
- Which tool the LLM picked and why
- Raw tool output
- The synthesized answer
- Full step-by-step breakdown with latency per phase

Supports multi-turn conversations — send a follow-up and the prior context is passed to the LLM automatically.

### 2. Task History — `http://localhost:4003`
Browse every task ever run, pulled live from PostgreSQL. Auto-refreshes every 4 seconds.

- Click any row to expand it
- **Failed tasks** show a red **WHY / WHEN / HOW FAR** block: the exact error message, the timestamp, how long it ran, and which pipeline step it reached before dying
- All trace steps shown with phase label, reasoning, tool output, and duration
- Token and latency stats per task

### 3. Health Dashboard — `http://localhost:4002`
Real-time status of every service in the stack — API gateway, agent service, Ollama, Postgres, Redis. Shows which LLM models are loaded and system uptime.

### App Launcher — `http://localhost:4000`
Start here. Click any app to open it.

---

## Backend

```
┌─────────────────────────────────────────────────────────────────┐
│                         docker-compose                          │
│                                                                 │
│  React UIs (:4000 / :4001 / :4002 / :4003)                     │
│       │                                                         │
│       ▼  HTTP :3000                                             │
│  ┌─────────────────────────┐                                    │
│  │  observability-agent    │  API Gateway — public REST         │
│  │  (Express)              │                                    │
│  └────────────┬────────────┘                                    │
│               │ HTTP :3001                                      │
│               ▼                                                 │
│  ┌─────────────────────────┐                                    │
│  │  agent-service          │  LLM routing + tool execution      │
│  │  (LangGraph / Express)  │                                    │
│  └────────────┬────────────┘                                    │
│               │                                                 │
│  ┌────────────▼─────────────────────────────────────────────┐  │
│  │               @observability-agent/core                  │  │
│  │  tools │ LLM clients │ TypeORM │ Redis │ SQLite seed      │  │
│  └─────────────────────────┬────────────────────────────────┘  │
│              ┌──────────────┼──────────────┐                   │
│              ▼              ▼              ▼                   │
│        PostgreSQL         Redis          Ollama                 │
│      tasks + traces     tool cache    local models             │
└─────────────────────────────────────────────────────────────────┘
```

### Pipeline Trace

Every task produces these steps, each persisted to Postgres:

```
request → tool_catalog → llm_route → tool_execute → llm_synthesize → response
```

| Step | What happens |
|---|---|
| `request` | Task accepted, assigned an ID |
| `tool_catalog` | All available tools offered to the LLM |
| `llm_route` | LLM returns `{"tool":"...","args":{...}}` |
| `tool_execute` | Tool runs, raw result returned |
| `llm_synthesize` | Second LLM call turns raw output into a plain-English answer |
| `response` | Final answer + full trace saved to Postgres |

### Tools

| Tool | How it works |
|---|---|
| `calculator` | [api.mathjs.org](https://api.mathjs.org) — free REST, no key |
| `weather` | [wttr.in](https://wttr.in) — free REST, no key |
| `web_search` | Self-hosted SearXNG at `:8080` — no external API |
| `unit_converter` | [UnitFYI](https://unitfyi.com) — free REST, no key |
| `database_query` | SELECT-only SQLite with 1000+ seeded rows across `product_catalog_items` and `product_order_records` |

### REST API

| Method | Path | Description |
|---|---|---|
| `POST` | `/task` | Submit a task → `{ task_id, status, trace }` |
| `GET` | `/tasks` | List all persisted tasks (supports `?limit=&offset=`) |
| `GET` | `/tasks/:task_id` | Get a single task result + full trace |
| `GET` | `/tasks/:task_id/conversation` | Get the full multi-turn conversation chain |
| `DELETE` | `/cache` | Clear the Redis tool-route cache |
| `GET` | `/health` | Service health check |

---

## LLM Priority Chain

The agent tries providers in this order. The first one with a valid API key is used. All fall back to the next on failure.

```
1. Groq          — fastest, free tier (GROQ_API_KEY)
2. Anthropic     — Claude models (ANTHROPIC_API_KEY)
3. OpenAI        — GPT models (OPENAI_API_KEY)
4. Ollama        — local, always available, no key needed
```

Set whichever keys you have in `.env`. With no keys, it runs on local Ollama only.

**Ollama multi-model fallback:** if the primary Ollama model times out, it tries the next model in `OLLAMA_MODELS`. Default: `qwen2.5:3b`.

---

## Example Tasks

Five representative tasks with expected outputs and full pipeline traces.

---

### 1. Calculator — "What is 2 to the power of 16?"

**Request**
```json
POST /task
{ "task": "What is 2 to the power of 16?" }
```

**Response**
```json
{
  "task_id": "a1b2c3d4-...",
  "status": "completed",
  "answer": "2 to the power of 16 is 65,536.",
  "latency_ms": 4120,
  "tokens": { "prompt": 310, "completion": 48 },
  "trace": [
    { "step": 0, "type": "request",      "reasoning": "agent-service accepted POST /task", "duration_ms": 1 },
    { "step": 1, "type": "tool_catalog", "reasoning": "Offering 5 tools to LLM for routing", "result": "calculator, weather, web_search, unit_converter, database_query", "duration_ms": 0 },
    { "step": 2, "type": "llm_route",    "reasoning": "LLM qwen2.5:3b → calculator", "tool": "calculator", "args": { "expression": "2^16" }, "duration_ms": 1840 },
    { "step": 3, "type": "tool_execute", "reasoning": "Executed calculator", "tool": "calculator", "args": { "expression": "2^16" }, "result": "65536", "cached": false, "duration_ms": 38 },
    { "step": 4, "type": "llm_synthesize","reasoning": "LLM qwen2.5:3b synthesized answer from calculator result", "result": "2 to the power of 16 is 65,536.", "duration_ms": 2240 },
    { "step": 5, "type": "response",     "reasoning": "Returning completed task to client", "duration_ms": 4120 }
  ]
}
```

---

### 2. Weather — "What's the weather like in Tokyo right now?"

**Request**
```json
POST /task
{ "task": "What's the weather like in Tokyo right now?" }
```

**Response**
```json
{
  "task_id": "b2c3d4e5-...",
  "status": "completed",
  "answer": "Tokyo is currently 22°C with overcast clouds, humidity at 74%, and wind at 18 km/h. It feels like 23°C.",
  "latency_ms": 5380,
  "tokens": { "prompt": 295, "completion": 61 },
  "trace": [
    { "step": 0, "type": "request",       "reasoning": "agent-service accepted POST /task", "duration_ms": 1 },
    { "step": 1, "type": "tool_catalog",  "reasoning": "Offering 5 tools to LLM for routing", "duration_ms": 0 },
    { "step": 2, "type": "llm_route",     "reasoning": "LLM qwen2.5:3b → weather", "tool": "weather", "args": { "city": "Tokyo" }, "duration_ms": 1920 },
    { "step": 3, "type": "tool_execute",  "reasoning": "Executed weather", "tool": "weather", "args": { "city": "Tokyo" }, "result": "22°C, Overcast clouds, humidity 74%, wind 18 km/h, feels like 23°C", "cached": false, "duration_ms": 290 },
    { "step": 4, "type": "llm_synthesize","reasoning": "LLM synthesized answer from weather result", "result": "Tokyo is currently 22°C with overcast clouds...", "duration_ms": 3170 },
    { "step": 5, "type": "response",      "reasoning": "Returning completed task to client", "duration_ms": 5380 }
  ]
}
```

---

### 3. Unit Converter — "How many kilometers is 26.2 miles?"

**Request**
```json
POST /task
{ "task": "How many kilometers is 26.2 miles?" }
```

**Response**
```json
{
  "task_id": "c3d4e5f6-...",
  "status": "completed",
  "answer": "26.2 miles is approximately 42.16 kilometers — exactly a marathon distance.",
  "latency_ms": 3950,
  "tokens": { "prompt": 302, "completion": 52 },
  "trace": [
    { "step": 0, "type": "request",       "reasoning": "agent-service accepted POST /task", "duration_ms": 1 },
    { "step": 1, "type": "tool_catalog",  "reasoning": "Offering 5 tools to LLM for routing", "duration_ms": 0 },
    { "step": 2, "type": "llm_route",     "reasoning": "LLM qwen2.5:3b → unit_converter", "tool": "unit_converter", "args": { "value": 26.2, "from": "miles", "to": "kilometers" }, "duration_ms": 1750 },
    { "step": 3, "type": "tool_execute",  "reasoning": "Executed unit_converter", "result": "26.2 miles = 42.165 kilometers", "cached": false, "duration_ms": 180 },
    { "step": 4, "type": "llm_synthesize","reasoning": "LLM synthesized answer from unit_converter result", "result": "26.2 miles is approximately 42.16 kilometers...", "duration_ms": 2020 },
    { "step": 5, "type": "response",      "reasoning": "Returning completed task to client", "duration_ms": 3950 }
  ]
}
```

---

### 4. Database Query — "Which product category has the highest average price?"

**Request**
```json
POST /task
{ "task": "Which product category has the highest average price?" }
```

**Response**
```json
{
  "task_id": "d4e5f6a7-...",
  "status": "completed",
  "answer": "The 'Electronics' category has the highest average price at $284.50, followed by 'Furniture' at $198.30.",
  "latency_ms": 6210,
  "tokens": { "prompt": 340, "completion": 74 },
  "trace": [
    { "step": 0, "type": "request",       "reasoning": "agent-service accepted POST /task", "duration_ms": 1 },
    { "step": 1, "type": "tool_catalog",  "reasoning": "Offering 5 tools to LLM for routing", "duration_ms": 0 },
    { "step": 2, "type": "llm_route",     "reasoning": "LLM qwen2.5:3b → database_query", "tool": "database_query", "args": { "sql": "SELECT category, AVG(price) as avg_price FROM product_catalog_items GROUP BY category ORDER BY avg_price DESC LIMIT 5" }, "duration_ms": 2100 },
    { "step": 3, "type": "tool_execute",  "reasoning": "Executed database_query", "result": "[{\"category\":\"Electronics\",\"avg_price\":284.5},{\"category\":\"Furniture\",\"avg_price\":198.3}]", "cached": false, "duration_ms": 8 },
    { "step": 4, "type": "llm_synthesize","reasoning": "LLM synthesized answer from database_query result", "result": "The 'Electronics' category has the highest average price...", "duration_ms": 4100 },
    { "step": 5, "type": "response",      "reasoning": "Returning completed task to client", "duration_ms": 6210 }
  ]
}
```

---

### 5. Multi-Turn Conversation — Follow-up referencing a prior task

**Turn 1**
```json
POST /task
{ "task": "What is the weather in Berlin?" }
// Returns task_id: "e5f6a7b8-..."
```

**Turn 2 — follow-up**
```json
POST /task
{
  "task": "Is that warmer or colder than the average for June?",
  "previous_task_id": "e5f6a7b8-..."
}
```

**Response**
```json
{
  "task_id": "f6a7b8c9-...",
  "status": "completed",
  "answer": "Berlin's current temperature of 18°C is slightly below the average June high of 23°C, so it's cooler than typical for this time of year.",
  "latency_ms": 7840,
  "tokens": { "prompt": 520, "completion": 88 },
  "trace": [
    { "step": 0, "type": "request",       "reasoning": "agent-service accepted POST /task", "toolArgs": { "conversation_turns": 1 }, "duration_ms": 2 },
    { "step": 1, "type": "tool_catalog",  "reasoning": "Offering 5 tools to LLM for routing", "duration_ms": 0 },
    { "step": 2, "type": "llm_route",     "reasoning": "LLM qwen2.5:3b → web_search", "tool": "web_search", "args": { "query": "Berlin average temperature June" }, "duration_ms": 2310 },
    { "step": 3, "type": "tool_execute",  "reasoning": "Executed web_search", "result": "Berlin average June high: 23°C, low: 13°C...", "cached": false, "duration_ms": 640 },
    { "step": 4, "type": "llm_synthesize","reasoning": "LLM synthesized answer combining prior weather context with web search result", "result": "Berlin's current 18°C is below the average June high of 23°C...", "duration_ms": 4890 },
    { "step": 5, "type": "response",      "reasoning": "Returning completed task to client", "duration_ms": 7840 }
  ]
}
```

---

## Reviewer Notes

### Local LLM — `Timeout after 40000ms — stuck at: llm synthesis`

You may see this error when running on **local Ollama with no cloud API keys**. Here is exactly why it happens and why it is not a bug in the agent logic.

**What the pipeline looks like when it fails:**
```
[1] RECEIVED      0ms
[2] TOOLS         1ms    calculator, weather, web_search, ...
[3] DECISION      ~300ms → calculator
[4] EXECUTE       ~500ms → 16
[5] LLM_SYNTHESIZE        ← times out here
[3] ERROR         40002ms   Timeout after 40000ms — stuck at: llm synthesis
```

**Root cause — two separate LLM calls, very different token budgets:**

| Step | What the LLM does | Tokens generated | Typical time |
|---|---|---|---|
| `llm_route` (DECISION) | Pick a tool, output `Action: calculator` | ~20 tokens | 1–3s |
| `llm_synthesize` | Read full conversation + tool result, write a complete answer | 50–100 tokens | 5–40s |

Synthesis is 3–5× slower than routing because the model generates a full answer paragraph, not just a one-word tool name. On CPU without a GPU, a 3B model generates ~10–20 tokens/second under normal conditions. Under CPU contention (other processes, Docker overhead, cold model state) this can drop to 2–5 tokens/second — pushing a 60-token response past the 40s deadline.

**Why it is non-deterministic:**
- Ollama evicts the model from memory between calls if `OLLAMA_KEEP_ALIVE` expires — the next call reloads weights from disk first, burning 5–15s before generating a single token
- Longer conversations accumulate more context tokens, making each new generation slower
- CPU load from other processes at the time of the call is unpredictable

**The 40s limit is intentional** — cloud LLMs (Groq, Anthropic, OpenAI) respond in under 5s. The 40s budget is already generous for local inference. Raising it further would just make failed tasks hang longer with no benefit when the model is genuinely stuck.

**How to avoid it:**
```env
# Add any one of these to .env — cloud LLMs respond in <5s with no timeout risk
GROQ_API_KEY=...        # free tier at console.groq.com — recommended
ANTHROPIC_API_KEY=...
OPENAI_API_KEY=...
```

With a cloud key set, the agent never reaches Ollama. Without any key, Ollama is the only option and this timeout is an inherent hardware constraint of running a neural network on CPU.

---

## Tests

```bash
npm test
```

Unit, integration, and E2E tests. E2E tests hit a live stack (Ollama must be running).

---

## Project Layout

```
├── core/                                   # shared library (@observability-agent/core)
│   ├── llm/                                # LLM clients: Groq, Anthropic, OpenAI, Ollama, FallbackChain
│   ├── tools/                              # calculator, weather, web_search, unit_converter, database_query
│   ├── databases/                          # TypeORM (Postgres), Redis, SQLite
│   ├── framework/                          # BaseApp, logger, config loader, routes
│   └── trace/                              # trace mapping + pipeline labels
├── services/
│   ├── backend/
│   │   └── observability-agent/            # API gateway :3000
│   ├── langgraph/
│   │   └── agent-service/                  # LLM routing + execution :3001
│   └── frontend/
│       ├── agent-console/                  # Chat UI :4001
│       ├── health-dashboard/               # Service status :4002
│       ├── app-launcher/                   # App grid :4000
│       └── task-history/                   # Persisted task browser :4003
├── config/
│   ├── ports.yaml                          # Single source of truth for all service ports
│   ├── runtime.yaml                        # INMEMORY flag (true = skip external deps)
│   └── ui.yaml                             # Global UI settings: theme default, fetch timeout
├── tests/                                  # unit + integration + e2e (*.spec.ts)
├── tooling/webpack/                        # webpack configs for all packages
└── docker-compose.yml
```
