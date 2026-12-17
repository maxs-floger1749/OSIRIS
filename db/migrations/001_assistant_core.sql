-- OSIRIS Assistant Core & Memory Schema (PostgreSQL 16 + pgvector)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS devices (
  device_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'desktop', 'web')),
  display_name TEXT NOT NULL,
  push_token TEXT,
  capabilities JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_devices_user ON devices (user_id, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS assistant_tasks (
  task_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id TEXT,
  user_id TEXT NOT NULL,
  origin_device_id UUID REFERENCES devices(device_id) ON DELETE SET NULL,
  origin_platform TEXT NOT NULL CHECK (origin_platform IN ('android', 'desktop', 'web')),
  input_mode TEXT NOT NULL CHECK (input_mode IN ('text', 'voice')),
  prompt TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'queued', 'planning', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled'
  )),
  budget JSONB NOT NULL,
  result_summary TEXT,
  artifact_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON assistant_tasks (user_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS task_steps (
  step_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES assistant_tasks(task_id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  title TEXT NOT NULL,
  tool_name TEXT,
  status TEXT NOT NULL CHECK (status IN (
    'pending', 'running', 'awaiting_approval', 'completed', 'failed', 'skipped'
  )),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_steps_task ON task_steps (task_id, step_order);

CREATE TABLE IF NOT EXISTS approval_requests (
  approval_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES assistant_tasks(task_id) ON DELETE CASCADE,
  step_id UUID NOT NULL REFERENCES task_steps(step_id) ON DELETE CASCADE,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('write', 'external_action', 'critical')),
  action_title TEXT NOT NULL,
  target_resource TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  decided_by_device_id UUID REFERENCES devices(device_id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approvals_pending ON approval_requests (task_id, status);

CREATE TABLE IF NOT EXISTS sync_events (
  event_seq BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sync_user_seq ON sync_events (user_id, event_seq);

CREATE TABLE IF NOT EXISTS memory_records (
  memory_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  project_id TEXT,
  memory_type TEXT NOT NULL CHECK (memory_type IN ('working', 'episodic', 'semantic', 'project', 'profile')),
  privacy TEXT NOT NULL CHECK (privacy IN ('private', 'shared')),
  content TEXT NOT NULL,
  embedding VECTOR(1536),
  tags TEXT[] NOT NULL DEFAULT '{}',
  provenance JSONB NOT NULL,
  superseded_by UUID REFERENCES memory_records(memory_id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_memory_user_type ON memory_records (user_id, memory_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_memory_tags ON memory_records USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_memory_embedding ON memory_records USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS audit_log (
  audit_id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  device_id UUID,
  task_id UUID,
  action TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  target_resource TEXT,
  outcome TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON audit_log (user_id, created_at DESC);
