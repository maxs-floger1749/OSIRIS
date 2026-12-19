import { Pool } from 'pg';
import { createOsirisRuntime } from '../assistant/runtime/bootstrap';
import { IntelligenceOrchestrator, type SyncPublisher, type TaskStore } from '../assistant/core/orchestrator';
import { ToolRegistry } from '../assistant/core/tool-registry';
import { LlmTaskPlanner } from '../assistant/core/llm-planner';
import { OllamaTaskPlanner, RoutedTaskPlanner, type PlannerMode } from '../assistant/core/routed-task-planner';
import type { ApprovalRequest, AssistantTask } from '../assistant/core/task-types';
import type { SyncEvent, SyncEventInput } from '../assistant/sync/sync-types';
import type { MemoryQuery, MemoryRecord } from '../assistant/memory/memory-contract';
import type { DevSandboxRunner } from '../assistant/self/improvement-engine';

class InMemoryTaskStore implements TaskStore {
  private readonly tasks = new Map<string, AssistantTask>();
  private readonly approvals = new Map<string, ApprovalRequest>();

  async save(task: AssistantTask): Promise<void> {
    this.tasks.set(task.taskId, structuredClone(task));
  }
  async get(taskId: string): Promise<AssistantTask | undefined> {
    const t = this.tasks.get(taskId);
    return t ? structuredClone(t) : undefined;
  }
  async list(): Promise<AssistantTask[]> {
    return Array.from(this.tasks.values()).map((t) => structuredClone(t));
  }
  async saveApproval(approval: ApprovalRequest): Promise<void> {
    this.approvals.set(approval.approvalId, structuredClone(approval));
  }
  async getApproval(approvalId: string): Promise<ApprovalRequest | undefined> {
    const a = this.approvals.get(approvalId);
    return a ? structuredClone(a) : undefined;
  }
}

class InMemorySyncPublisher implements SyncPublisher {
  private seq = 0;
  private readonly events: Array<{ userId: string; event: SyncEvent }> = [];
  private readonly listeners = new Map<string, Set<(ev: SyncEvent) => void>>();

  subscribe(userId: string, fn: (ev: SyncEvent) => void): () => void {
    let set = this.listeners.get(userId);
    if (!set) {
      set = new Set();
      this.listeners.set(userId, set);
    }
    set.add(fn);
    return () => set?.delete(fn);
  }

  async listAfter(userId: string, afterSeq: number): Promise<SyncEvent[]> {
    return this.events.filter((e) => e.userId === userId && e.event.eventSeq > afterSeq).map((e) => e.event);
  }

  async publish(userId: string, event: SyncEventInput): Promise<void> {
    this.seq += 1;
    const full = { ...event, eventSeq: this.seq } as SyncEvent;
    this.events.push({ userId, event: full });
    if (this.events.length > 500) this.events.shift();
    this.listeners.get(userId)?.forEach((fn) => fn(full));
  }
}

class InMemoryMemoryStore {
  private readonly records: MemoryRecord[] = [];
  async saveRecord(r: MemoryRecord): Promise<void> {
    this.records.unshift(r);
  }
  async search(q: MemoryQuery): Promise<MemoryRecord[]> {
    return this.records
      .filter((r) => r.userId === q.userId && (!q.semanticText || r.content.toLowerCase().includes(q.semanticText.toLowerCase())))
      .slice(0, q.limit ?? 20);
  }
}

export interface OsirisRuntimeHandle {
  mode: 'postgres' | 'memory';
  orchestrator: IntelligenceOrchestrator;
  taskStore: TaskStore & { list?: () => Promise<AssistantTask[]> };
  memoryStore: { search(q: MemoryQuery): Promise<MemoryRecord[]>; saveRecord(r: MemoryRecord): Promise<void> };
  syncPublisher: SyncPublisher & {
    subscribe(userId: string, fn: (ev: SyncEvent) => void): () => void;
    listAfter(userId: string, afterSeq: number): Promise<SyncEvent[]>;
  };
}

const noopDevRunner: DevSandboxRunner = {
  async createBranch() {},
  async applyPatch() {},
  async runTypecheckAndTests() {
    return { ok: false, summary: 'DevSandboxRunner not configured in runtime' };
  },
  async openPullRequest() {
    throw new Error('GitHub PR runner not configured');
  },
};

declare global {
  var __osirisRuntime: OsirisRuntimeHandle | undefined;
  var __osirisPgPool: Pool | undefined;
}

export function getOsirisRuntime(): OsirisRuntimeHandle {
  if (globalThis.__osirisRuntime) {
    return globalThis.__osirisRuntime;
  }

  const geminiApiKey = process.env.GEMINI_API_KEY ?? '';
  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl) {
    const pool = globalThis.__osirisPgPool ?? new Pool({ connectionString: databaseUrl });
    globalThis.__osirisPgPool = pool;
    const rt = createOsirisRuntime({
      db: pool,
      geminiApiKey,
      userId: process.env.OSIRIS_DEFAULT_USER_ID ?? 'owner',
      devRunner: noopDevRunner,
    });
    globalThis.__osirisRuntime = {
      mode: 'postgres',
      orchestrator: rt.orchestrator,
      taskStore: rt.taskStore,
      memoryStore: rt.memoryStore,
      syncPublisher: rt.syncPublisher,
    };
    return globalThis.__osirisRuntime;
  }

  const taskStore = new InMemoryTaskStore();
  const memoryStore = new InMemoryMemoryStore();
  const syncPublisher = new InMemorySyncPublisher();
  const registry = new ToolRegistry();

  registry.register({
    name: 'memory.search',
    domain: 'memory',
    description: 'Поиск в памяти пользователя',
    riskLevel: 'read',
    requiredScopes: ['memory:read'],
    timeoutMs: 5000,
    async execute(input: { text?: string }, ctx) {
      const rows = await memoryStore.search({
        userId: ctx.userId,
        semanticText: typeof input.text === 'string' ? input.text : undefined,
      });
      return { ok: true, untrustedExternalData: false, data: rows };
    },
  });

  const configuredMode = process.env.OSIRIS_INTELLIGENCE_MODE;
  const plannerMode: PlannerMode = configuredMode === 'api' || configuredMode === 'coop' || configuredMode === 'ollama'
    ? configuredMode
    : 'local';
  const localPlanner = new OllamaTaskPlanner(registry);
  const cloudPlanner = geminiApiKey ? new LlmTaskPlanner(registry, { apiKey: geminiApiKey }) : undefined;
  const planner = new RoutedTaskPlanner(plannerMode, localPlanner, cloudPlanner);

  const orchestrator = new IntelligenceOrchestrator(taskStore, registry, planner, syncPublisher);
  globalThis.__osirisRuntime = {
    mode: 'memory',
    orchestrator,
    taskStore,
    memoryStore,
    syncPublisher,
  };
  return globalThis.__osirisRuntime;
}
