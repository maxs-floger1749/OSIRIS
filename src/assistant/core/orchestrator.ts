import { randomUUID } from 'node:crypto';
import type {
  ApprovalRequest,
  AssistantTask,
  ClientPlatform,
  ExecutionBudget,
  TaskStep,
} from './task-types';
import type { ToolRegistry } from './tool-registry';
import type { SyncEventInput } from '../sync/sync-types';

export interface PlannedAction {
  title: string;
  toolName: string;
  input: Record<string, unknown>;
}

export interface TaskPlanner {
  plan(task: AssistantTask): Promise<PlannedAction[]>;
}

export interface TaskStore {
  save(task: AssistantTask): Promise<void>;
  get(taskId: string): Promise<AssistantTask | undefined>;
  saveApproval(approval: ApprovalRequest): Promise<void>;
  getApproval(approvalId: string): Promise<ApprovalRequest | undefined>;
}

export interface SyncPublisher {
  publish(userId: string, event: SyncEventInput): Promise<void>;
}

export interface CreateTaskInput {
  userId: string;
  projectId?: string;
  originDeviceId: string;
  originPlatform: ClientPlatform;
  inputMode: 'text' | 'voice';
  prompt: string;
  grantedScopes: string[];
  budget?: Partial<ExecutionBudget>;
}

const DEFAULT_BUDGET: ExecutionBudget = {
  maxSteps: 10,
  maxToolCallsPerStep: 4,
  maxTotalTokens: 120_000,
  timeoutMs: 180_000,
  maxExternalRequests: 25,
};

export class IntelligenceOrchestrator {
  private readonly activeAbortControllers = new Map<string, AbortController>();
  private readonly plannedQueues = new Map<string, PlannedAction[]>();

  constructor(
    private readonly store: TaskStore,
    private readonly registry: ToolRegistry,
    private readonly planner: TaskPlanner,
    private readonly sync: SyncPublisher,
  ) {}

  async submitTask(input: CreateTaskInput): Promise<AssistantTask> {
    const now = new Date().toISOString();
    const task: AssistantTask = {
      taskId: randomUUID(),
      projectId: input.projectId,
      userId: input.userId,
      originDeviceId: input.originDeviceId,
      originPlatform: input.originPlatform,
      inputMode: input.inputMode,
      prompt: input.prompt,
      status: 'queued',
      budget: { ...DEFAULT_BUDGET, ...input.budget },
      grantedScopes: [...input.grantedScopes],
      steps: [],
      createdAt: now,
      updatedAt: now,
      version: 1,
    };

    await this.store.save(task);
    await this.sync.publish(task.userId, { type: 'task.updated', task });
    return task;
  }

  async runTask(taskId: string): Promise<AssistantTask> {
    const task = await this.store.get(taskId);
    if (!task) throw new Error(`Task not found: ${taskId}`);
    if (task.status === 'cancelled' || task.status === 'completed') return task;

    const abortController = new AbortController();
    this.activeAbortControllers.set(taskId, abortController);
    const globalTimer = setTimeout(() => abortController.abort(), task.budget.timeoutMs);

    try {
      if (task.steps.some((step) => step.status === 'running')) {
        const interrupted = task.steps.find((step) => step.status === 'running')!;
        interrupted.status = 'failed';
        interrupted.finishedAt = new Date().toISOString();
        interrupted.error = 'Execution was interrupted; automatic replay is blocked to prevent duplicate external effects. Reconcile this step manually.';
        task.status = 'failed';
        task.resultSummary = interrupted.error;
        await this.persistAndNotify(task);
        return task;
      }

      if (task.status === 'queued' || (task.status === 'planning' && task.steps.length === 0)) {
        task.status = 'planning';
        await this.persistAndNotify(task);

        const actions = await this.planner.plan(task);
        if (actions.length > task.budget.maxSteps) {
          throw new Error(`Plan exceeds maxSteps budget (${actions.length} > ${task.budget.maxSteps})`);
        }
        this.plannedQueues.set(taskId, [...actions]);
        task.steps = actions.map((a, idx) => ({
          stepId: randomUUID(),
          order: idx + 1,
          title: a.title,
          toolName: a.toolName,
          status: 'pending',
          actionInput: structuredClone(a.input),
        }));
      }

      return await this.executeRemainingSteps(task, abortController.signal);
    } catch (err) {
      task.status = abortController.signal.aborted ? 'cancelled' : 'failed';
      task.resultSummary = err instanceof Error ? err.message : String(err);
      await this.persistAndNotify(task);
      return task;
    } finally {
      clearTimeout(globalTimer);
      this.activeAbortControllers.delete(taskId);
    }
  }

  async resolveApproval(
    approvalId: string,
    decision: 'approved' | 'rejected',
    deviceId: string,
  ): Promise<AssistantTask> {
    const approval = await this.store.getApproval(approvalId);
    if (!approval) throw new Error(`Approval not found: ${approvalId}`);
    if (approval.status !== 'pending') throw new Error(`Approval already resolved: ${approval.status}`);
    if (Date.now() >= new Date(approval.expiresAt).getTime()) {
      approval.status = 'expired';
      await this.store.saveApproval(approval);
      throw new Error('Approval has expired; request a fresh approval before continuing.');
    }

    const task = await this.store.get(approval.taskId);
    if (!task) throw new Error(`Task not found: ${approval.taskId}`);
    if (task.pendingApproval?.approvalId !== approval.approvalId) {
      throw new Error('Approval does not match the task current pending approval.');
    }

    approval.status = decision;
    approval.decidedByDeviceId = deviceId;
    approval.decidedAt = new Date().toISOString();
    await this.store.saveApproval(approval);
    await this.sync.publish(task.userId, {
      type: 'approval.resolved',
      approvalId: approval.approvalId,
      status: approval.status,
    });

    if (decision === 'rejected') {
      const step = task.steps.find((s) => s.stepId === approval.stepId);
      if (step) step.status = 'skipped';
      task.pendingApproval = undefined;
      task.status = 'cancelled';
      task.resultSummary = `Операция «${approval.actionTitle}» отклонена пользователем.`;
      await this.persistAndNotify(task);
      this.plannedQueues.delete(task.taskId);
      return task;
    }

    task.pendingApproval = undefined;
    task.status = 'running';
    await this.persistAndNotify(task);

    const abortController = new AbortController();
    this.activeAbortControllers.set(task.taskId, abortController);
    try {
      return await this.executeRemainingSteps(task, abortController.signal, true);
    } finally {
      this.activeAbortControllers.delete(task.taskId);
    }
  }

  async cancelTask(taskId: string, reason = 'Cancelled by user'): Promise<AssistantTask> {
    const task = await this.store.get(taskId);
    if (!task) throw new Error(`Task not found: ${taskId}`);
    this.activeAbortControllers.get(taskId)?.abort();
    this.plannedQueues.delete(taskId);
    task.status = 'cancelled';
    task.pendingApproval = undefined;
    task.resultSummary = reason;
    await this.persistAndNotify(task);
    return task;
  }

  private async executeRemainingSteps(
    task: AssistantTask,
    abortSignal: AbortSignal,
    approvedCurrentStep = false,
  ): Promise<AssistantTask> {
    const queue = this.plannedQueues.get(task.taskId) ?? task.steps.map((step) => ({
      title: step.title,
      toolName: step.toolName ?? '',
      input: step.actionInput ?? {},
    }));
    const grantedScopes = task.grantedScopes ?? [];
    task.status = 'running';
    await this.persistAndNotify(task);

    for (let i = 0; i < task.steps.length; i++) {
      if (abortSignal.aborted) {
        task.status = 'cancelled';
        await this.persistAndNotify(task);
        return task;
      }

      const step: TaskStep = task.steps[i];
      if (step.status === 'completed' || step.status === 'skipped') continue;

      const action = queue[i] ?? (step.toolName ? { title: step.title, toolName: step.toolName, input: step.actionInput ?? {} } : undefined);
      const tool = action ? this.registry.get(action.toolName) : undefined;
      if (!action || !tool) {
        step.status = 'failed';
        step.error = `Tool not found: ${action?.toolName ?? 'unknown'}`;
        task.status = 'failed';
        await this.persistAndNotify(task);
        return task;
      }

      if (tool.riskLevel !== 'read' && !(approvedCurrentStep && step.status === 'awaiting_approval')) {
        const approval: ApprovalRequest = {
          approvalId: randomUUID(),
          taskId: task.taskId,
          stepId: step.stepId,
          riskLevel: tool.riskLevel,
          actionTitle: step.title,
          targetResource: tool.name,
          summary: `Запуск инструмента ${tool.name} (уровень риска: ${tool.riskLevel})`,
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          status: 'pending',
        };
        step.status = 'awaiting_approval';
        task.status = 'awaiting_approval';
        task.pendingApproval = approval;
        await this.store.saveApproval(approval);
        await this.persistAndNotify(task);
        await this.sync.publish(task.userId, { type: 'approval.required', approval });
        return task;
      }

      approvedCurrentStep = false;
      step.status = 'running';
      step.startedAt = new Date().toISOString();
      await this.persistAndNotify(task);

      const res = await this.registry.executeWithTimeout(action.toolName, action.input, {
        taskId: task.taskId,
        userId: task.userId,
        deviceId: task.originDeviceId,
        abortSignal,
        grantedScopes,
      });

      step.finishedAt = new Date().toISOString();
      if (!res.ok) {
        step.status = 'failed';
        step.error = res.errorMessage ?? res.errorCode ?? 'Tool failed';
        task.status = 'failed';
        task.resultSummary = step.error;
        await this.persistAndNotify(task);
        return task;
      }

      step.status = 'completed';
      await this.persistAndNotify(task);
    }

    task.status = 'completed';
    task.resultSummary = 'Все этапы задачи успешно выполнены.';
    this.plannedQueues.delete(task.taskId);
    await this.persistAndNotify(task);
    return task;
  }

  private async persistAndNotify(task: AssistantTask): Promise<void> {
    task.version += 1;
    task.updatedAt = new Date().toISOString();
    await this.store.save(task);
    await this.sync.publish(task.userId, { type: 'task.updated', task });
  }
}
