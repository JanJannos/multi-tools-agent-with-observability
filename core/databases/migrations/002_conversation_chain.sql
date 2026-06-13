ALTER TABLE agent_tasks
  ADD COLUMN IF NOT EXISTS previous_task_id UUID REFERENCES agent_tasks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_agent_tasks_previous ON agent_tasks(previous_task_id);
