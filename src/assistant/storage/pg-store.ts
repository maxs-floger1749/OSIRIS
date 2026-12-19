import type { ApprovalRequest, AssistantTask } from '../core/task-types';
import type { SyncPublisher, TaskStore } from '../core/orchestrator';
import type { MemoryQuery, MemoryRecord } from '../memory/memory-contract';
import type { MemoryWriter } from '../automation/freelance-agent';
import type { SyncEvent, SyncEventInput } from '../sync/sync-types';

export interface PgQueryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export class PostgresTaskStore implements TaskStore {
  constructor(private readonly db: PgQueryable) {}

  async save(task: AssistantTask): Promise<void> {
    await this.db.query(
      `INSERT INTO assistant_tasks (
        task_id, project_id, user_id, origin_device_id, origin_platform,
        input_mode, prompt, status, budget, granted_scopes, result_summary, artifact_urls, version, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12::jsonb, $13, $14, $15)
      ON CONFLICT (task_id) DO UPDATE SET
        status = EXCLUDED.status,
        result_summary = EXCLUDED.result_summary,
        artifact_urls = EXCLUDED.artifact_urls,
        version = EXCLUDED.version,
        updated_at = EXCLUDED.updated_at,
        granted_scopes = EXCLUDED.granted_scopes`,
      [
        task.taskId,
        task.projectId ?? null,
        task.userId,
        task.originDeviceId,
        task.originPlatform,
        task.inputMode,
        task.prompt,
        task.status,
        JSON.stringify(task.budget),
        JSON.stringify(task.grantedScopes ?? []),
        task.resultSummary ?? null,
        JSON.stringify(task.artifactUrls ?? []),
        task.version,
        task.createdAt,
        task.updatedAt,
      ],
    );

    for (const step of task.steps) {
      await this.db.query(
        `INSERT INTO task_steps (step_id, task_id, step_order, title, tool_name, status, started_at, finished_at, error, action_input)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
         ON CONFLICT (step_id) DO UPDATE SET
           status = EXCLUDED.status,
           started_at = EXCLUDED.started_at,
           finished_at = EXCLUDED.finished_at,
           error = EXCLUDED.error,
           action_input = EXCLUDED.action_input`,
        [
          step.stepId,
          task.taskId,
          step.order,
          step.title,
          step.toolName ?? null,
          step.status,
          step.startedAt ?? null,
          step.finishedAt ?? null,
          step.error ?? null,
          JSON.stringify(step.actionInput ?? {}),
        ],
      );
    }
  }

  async get(taskId: string): Promise<AssistantTask | undefined> {
    const taskRes = await this.db.query<Record<string, any>>(
      `SELECT * FROM assistant_tasks WHERE task_id = $1`,
      [taskId],
    );
    const row = taskRes.rows[0];
    if (!row) return undefined;

    const stepsRes = await this.db.query<Record<string, any>>(
      `SELECT * FROM task_steps WHERE task_id = $1 ORDER BY step_order ASC`,
      [taskId],
    );

    const approvalRes = await this.db.query<Record<string, any>>(
      `SELECT * FROM approval_requests
       WHERE task_id = $1 AND status = 'pending'
       ORDER BY created_at DESC LIMIT 1`,
      [taskId],
    );
    const pending = approvalRes.rows[0];

    return {
      taskId: row.task_id,
      projectId: row.project_id ?? undefined,
      userId: row.user_id,
      originDeviceId: row.origin_device_id,
      originPlatform: row.origin_platform,
      inputMode: row.input_mode,
      prompt: row.prompt,
      status: row.status,
      budget: row.budget,
      grantedScopes: row.granted_scopes ?? [],
      pendingApproval: pending ? {
        approvalId: pending.approval_id,
        taskId: pending.task_id,
        stepId: pending.step_id,
        riskLevel: pending.risk_level,
        actionTitle: pending.action_title,
        targetResource: pending.target_resource,
        summary: pending.summary,
        status: pending.status,
        expiresAt: new Date(pending.expires_at).toISOString(),
        decidedByDeviceId: pending.decided_by_device_id ?? undefined,
        decidedAt: pending.decided_at ? new Date(pending.decided_at).toISOString() : undefined,
      } : undefined,
      steps: stepsRes.rows.map((s) => ({
        stepId: s.step_id,
        order: s.step_order,
        title: s.title,
        toolName: s.tool_name ?? undefined,
        actionInput: s.action_input ?? {},
        status: s.status,
        startedAt: s.started_at ? new Date(s.started_at).toISOString() : undefined,
        finishedAt: s.finished_at ? new Date(s.finished_at).toISOString() : undefined,
        error: s.error ?? undefined,
      })),
      resultSummary: row.result_summary ?? undefined,
      artifactUrls: row.artifact_urls ?? [],
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      version: row.version,
    };
  }

  async saveApproval(approval: ApprovalRequest): Promise<void> {
    await this.db.query(
      `INSERT INTO approval_requests (
        approval_id, task_id, step_id, risk_level, action_title, target_resource,
        summary, status, decided_by_device_id, expires_at, decided_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (approval_id) DO UPDATE SET
        status = EXCLUDED.status,
        decided_by_device_id = EXCLUDED.decided_by_device_id,
        decided_at = EXCLUDED.decided_at`,
      [
        approval.approvalId,
        approval.taskId,
        approval.stepId,
        approval.riskLevel,
        approval.actionTitle,
        approval.targetResource,
        approval.summary,
        approval.status,
        approval.decidedByDeviceId ?? null,
        approval.expiresAt,
        approval.decidedAt ?? null,
      ],
    );
  }

  async getApproval(approvalId: string): Promise<ApprovalRequest | undefined> {
    const res = await this.db.query<Record<string, any>>(
      `SELECT * FROM approval_requests WHERE approval_id = $1`,
      [approvalId],
    );
    const r = res.rows[0];
    if (!r) return undefined;
    return {
      approvalId: r.approval_id,
      taskId: r.task_id,
      stepId: r.step_id,
      riskLevel: r.risk_level,
      actionTitle: r.action_title,
      targetResource: r.target_resource,
      summary: r.summary,
      status: r.status,
      decidedByDeviceId: r.decided_by_device_id ?? undefined,
      expiresAt: new Date(r.expires_at).toISOString(),
      decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : undefined,
    };
  }
}

export class PostgresMemoryStore implements MemoryWriter {
  constructor(private readonly db: PgQueryable) {}

  async saveRecord(record: MemoryRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO memory_records (
        memory_id, user_id, project_id, memory_type, privacy, content, tags, provenance, superseded_by, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11)
      ON CONFLICT (memory_id) DO UPDATE SET
        content = EXCLUDED.content,
        tags = EXCLUDED.tags,
        provenance = EXCLUDED.provenance,
        superseded_by = EXCLUDED.superseded_by,
        updated_at = EXCLUDED.updated_at`,
      [
        record.memoryId,
        record.userId,
        record.projectId ?? null,
        record.type,
        record.privacy,
        record.content,
        record.tags,
        JSON.stringify(record.provenance),
        record.supersededBy ?? null,
        record.createdAt,
        record.updatedAt,
      ],
    );
  }

  async search(query: MemoryQuery): Promise<MemoryRecord[]> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const res = await this.db.query<Record<string, any>>(
      `SELECT * FROM memory_records
       WHERE user_id = $1 AND deleted_at IS NULL
         AND ($2::text IS NULL OR project_id = $2)
         AND ($3::text[] IS NULL OR memory_type = ANY($3))
         AND ($4::text IS NULL OR content ILIKE '%' || $4 || '%')
       ORDER BY updated_at DESC
       LIMIT $5`,
      [
        query.userId,
        query.projectId ?? null,
        query.types && query.types.length > 0 ? query.types : null,
        query.semanticText ?? null,
        limit,
      ],
    );
    return res.rows.map((r) => ({
      memoryId: r.memory_id,
      userId: r.user_id,
      projectId: r.project_id ?? undefined,
      type: r.memory_type,
      privacy: r.privacy,
      content: r.content,
      tags: r.tags ?? [],
      provenance: r.provenance,
      supersededBy: r.superseded_by ?? undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }
}

type SyncListener = (event: SyncEvent) => void;

export class PostgresSyncPublisher implements SyncPublisher {
  private readonly listeners = new Map<string, Set<SyncListener>>();

  constructor(private readonly db: PgQueryable) {}

  subscribe(userId: string, listener: SyncListener): () => void {
    let set = this.listeners.get(userId);
    if (!set) {
      set = new Set();
      this.listeners.set(userId, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  async listAfter(userId: string, afterSeq: number, limit = 100): Promise<SyncEvent[]> {
    const res = await this.db.query<{ event_seq: string | number; event_type: string; payload: any }>(
      `SELECT event_seq, event_type, payload
       FROM sync_events
       WHERE user_id = $1 AND event_seq > $2
       ORDER BY event_seq ASC
       LIMIT $3`,
      [userId, afterSeq, limit],
    );
    return res.rows.map((r) => ({
      ...r.payload,
      type: r.event_type,
      eventSeq: Number(r.event_seq),
    }));
  }

  async publish(userId: string, event: SyncEventInput): Promise<void> {
    const res = await this.db.query<{ event_seq: string | number }>(
      `INSERT INTO sync_events (user_id, event_type, payload)
       VALUES ($1, $2, $3::jsonb)
       RETURNING event_seq`,
      [userId, event.type, JSON.stringify(event)],
    );
    const fullEvent = { ...event, eventSeq: Number(res.rows[0].event_seq) } as SyncEvent;
    this.listeners.get(userId)?.forEach((fn) => fn(fullEvent));
  }
}
