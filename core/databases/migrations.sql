CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE agent_tasks (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt            TEXT        NOT NULL,
  status            TEXT        NOT NULL DEFAULT 'running',
  answer            TEXT,
  error             TEXT,
  latency_ms        INTEGER,
  prompt_tokens     INTEGER,
  completion_tokens INTEGER,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at      TIMESTAMPTZ,
  previous_task_id  UUID        REFERENCES agent_tasks(id) ON DELETE SET NULL
);

CREATE INDEX idx_agent_tasks_created ON agent_tasks(created_at DESC);
CREATE INDEX idx_agent_tasks_previous ON agent_tasks(previous_task_id);

CREATE TABLE agent_trace_steps (
  id          SERIAL      PRIMARY KEY,
  task_id     UUID        NOT NULL REFERENCES agent_tasks(id) ON DELETE CASCADE,
  step_index  INTEGER     NOT NULL,
  type        TEXT        NOT NULL,
  reasoning   TEXT,
  tool_name   TEXT,
  tool_args   JSONB,
  tool_result TEXT,
  cached      BOOLEAN     NOT NULL DEFAULT FALSE,
  duration_ms INTEGER,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_trace_task ON agent_trace_steps(task_id, step_index);
