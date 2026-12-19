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

  it('restores persisted step inputs and grants in a fresh orchestrator instance', async () => {
    const { store, sync } = createMemoryDeps();
    const registry = new ToolRegistry();
    let executedInput: unknown;
    registry.register({
      name: 'notes.write',
      domain: 'documents',
      description: 'Write note',
      riskLevel: 'write',
      requiredScopes: ['notes:write'],
      timeoutMs: 2000,
      async execute(input) {
        executedInput = input;
        return { ok: true, untrustedExternalData: false, data: { saved: true } };
      },
    });
    const planner: TaskPlanner = {
      async plan() {
        return [{ title: 'Save note', toolName: 'notes.write', input: { text: 'durable payload' } }];
      },
    };

    const firstRuntime = new IntelligenceOrchestrator(store, registry, planner, sync);
    const created = await firstRuntime.submitTask({
      userId: 'u2',
      originDeviceId: 'd-android',
      originPlatform: 'android',
      inputMode: 'text',
      prompt: 'Save a note',
      grantedScopes: ['notes:write'],
    });
    const paused = await firstRuntime.runTask(created.taskId);
    expect(paused.status).toBe('awaiting_approval');

    const restartedRuntime = new IntelligenceOrchestrator(store, registry, planner, sync);
    const completed = await restartedRuntime.resolveApproval(
      paused.pendingApproval!.approvalId,
      'approved',
      'd-android',
    );
    expect(completed.status).toBe('completed');
    expect(executedInput).toEqual({ text: 'durable payload' });
  });

  it('does not replay a step left running after a process interruption', async () => {
    const { store, sync } = createMemoryDeps();
    const registry = new ToolRegistry();
    let executions = 0;
    registry.register({
      name: 'external.send',
      domain: 'automation',
      description: 'Send external message',
      riskLevel: 'read',
      requiredScopes: [],
      timeoutMs: 2000,
      async execute() {
        executions += 1;
        return { ok: true, untrustedExternalData: false, data: {} };
      },
    });
    const planner: TaskPlanner = { async plan() { return []; } };
    const task: AssistantTask = {
      taskId: 'interrupted-task',
      userId: 'u3',
      originDeviceId: 'd-web',
      originPlatform: 'web',
      inputMode: 'text',
      prompt: 'Interrupted',
      status: 'running',
      budget: { maxSteps: 2, maxToolCallsPerStep: 1, maxTotalTokens: 1000, timeoutMs: 10000, maxExternalRequests: 2 },
      grantedScopes: [],
      steps: [{
        stepId: 'step-1',
        order: 1,
        title: 'Possibly sent already',
        toolName: 'external.send',
        actionInput: {},
        status: 'running',
      }],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    };
    await store.save(task);

    const restartedRuntime = new IntelligenceOrchestrator(store, registry, planner, sync);
    const recovered = await restartedRuntime.runTask(task.taskId);
    expect(recovered.status).toBe('failed');
    expect(recovered.steps[0].error).toContain('automatic replay is blocked');
    expect(executions).toBe(0);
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
