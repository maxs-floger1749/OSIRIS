-- Persist enough execution context to resume safe, pending work after process restarts.
-- Existing in-flight steps are deliberately not replayed automatically by the orchestrator.
ALTER TABLE assistant_tasks
  ADD COLUMN IF NOT EXISTS granted_scopes JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE task_steps
  ADD COLUMN IF NOT EXISTS action_input JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_tasks_recovery
  ON assistant_tasks (status, updated_at)
  WHERE status IN ('queued', 'planning', 'running', 'awaiting_approval');
