import { describe, expect, it } from 'vitest';
import {
  IntelligenceOrchestrator,
  type SyncPublisher,
  type TaskPlanner,
  type TaskStore,
} from './orchestrator';
import { ToolRegistry } from './tool-registry';
import { SelfImprovementEngine } from '../self/improvement-engine';
import type { ApprovalRequest, AssistantTask } from './task-types';

function createMemoryDeps() {
  const tasks = new Map<string, AssistantTask>();
  const approvals = new Map<string, ApprovalRequest>();
  const events: unknown[] = [];

  const store: TaskStore = {
    async save(t) { tasks.set(t.taskId, structuredClone(t)); },
    async get(id) { const t = tasks.get(id); return t ? structuredClone(t) : undefined; },
    async saveApproval(a) { approvals.set(a.approvalId, structuredClone(a)); },
    async getApproval(id) { const a = approvals.get(id); return a ? structuredClone(a) : undefined; },
  };
  const sync: SyncPublisher = {
    async publish(_u, ev) { events.push(ev); },
  };
  return { store, sync, events };
}

describe('IntelligenceOrchestrator', () => {
  it('executes read-only tools automatically and pauses on write tools for approval', async () => {
    const { store, sync } = createMemoryDeps();
    const registry = new ToolRegistry();

    registry.register({
      name: 'osint.read',
      domain: 'osint',
      description: 'Read feed',
      riskLevel: 'read',
      requiredScopes: ['osint:read'],
      timeoutMs: 2000,
      async execute() { return { ok: true, untrustedExternalData: true, data: { count: 3 } }; },
    });

    registry.register({
      name: 'git.create_pr',
      domain: 'development',
      description: 'Open PR',
      riskLevel: 'write',
      requiredScopes: ['git:write'],
      timeoutMs: 2000,
      async execute() { return { ok: true, untrustedExternalData: false, data: { pr: '#12' } }; },
    });

    const planner: TaskPlanner = {
      async plan() {
        return [
          { title: 'Сбор OSINT', toolName: 'osint.read', input: {} },
          { title: 'Создать PR', toolName: 'git.create_pr', input: {} },
        ];
      },
    };

    const orchestrator = new IntelligenceOrchestrator(store, registry, planner, sync);
    const created = await orchestrator.submitTask({
      userId: 'u1',
      originDeviceId: 'd-android',
      originPlatform: 'android',
      inputMode: 'voice',
      prompt: 'Проверь данные и подготовь PR',
      grantedScopes: ['osint:read', 'git:write'],
    });

    const paused = await orchestrator.runTask(created.taskId);
    expect(paused.status).toBe('awaiting_approval');
    expect(paused.pendingApproval?.targetResource).toBe('git.create_pr');

    const completed = await orchestrator.resolveApproval(
      paused.pendingApproval!.approvalId,
      'approved',
      'd-android',
    );
    expect(completed.status).toBe('completed');
    expect(completed.steps.every((s) => s.status === 'completed')).toBe(true);
  });
});

describe('SelfImprovementEngine', () => {
  it('blocks automated modifications to protected security files', async () => {
    const engine = new SelfImprovementEngine();
    const res = await engine.prepareVerifiedImprovement(
      {
        proposalId: 'p1',
        category: 'code_patch',
        title: 'Disable guard',
        rationale: 'test',
        targetFiles: ['src/lib/ssrf-guard.ts'],
        branchName: 'osiris/improve-p1',
      },
      '// patch',
      {
        async createBranch() {},
        async applyPatch() {},
        async runTypecheckAndTests() { return { ok: true, summary: 'ok' }; },
        async openPullRequest() { return { prUrl: 'https://github.com/simplifaisoul/osiris/pull/999' }; },
      },
      true,
    );
    expect(res.status).toBe('rejected');
  });
});
