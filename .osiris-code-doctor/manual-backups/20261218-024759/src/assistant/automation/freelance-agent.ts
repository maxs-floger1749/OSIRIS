import { randomUUID } from 'node:crypto';
import type { MemoryRecord } from '../memory/memory-contract';
import type { DevSandboxRunner, ImprovementProposal, SelfImprovementEngine } from '../self/improvement-engine';

export interface FreelanceJob {
  jobId: string;
  source: string;
  title: string;
  description: string;
  budgetText?: string;
  url: string;
  requiredSkills: string[];
  publishedAt: string;
}

export interface FreelanceSourceAdapter {
  sourceName: string;
  fetchRecentJobs(limit: number): Promise<FreelanceJob[]>;
}

export interface FreelanceWorkResult {
  jobId: string;
  ok: boolean;
  completedParts: string[];
  incompleteOrBlocked: Array<{ item: string; reason: string }>;
  draftDeliverable?: string;
  failureCategory?: 'missing_tool' | 'insufficient_knowledge' | 'spec_ambiguity' | 'execution_error';
}

export interface FreelanceWorker {
  executeJob(job: FreelanceJob): Promise<FreelanceWorkResult>;
}

export interface MemoryWriter {
  saveRecord(record: MemoryRecord): Promise<void>;
}

export interface FreelanceCycleReport {
  job: FreelanceJob;
  workResult: FreelanceWorkResult;
  readyForOwnerApprovalToSend: boolean;
  learningTriggered: boolean;
  learningOutcome?: string;
  ownerSummary: string;
}

export class FreelanceAutonomousAgent {
  constructor(
    private readonly sources: FreelanceSourceAdapter[],
    private readonly worker: FreelanceWorker,
    private readonly memory: MemoryWriter,
    private readonly selfImprovement: SelfImprovementEngine,
    private readonly devRunner: DevSandboxRunner,
    private readonly userId: string,
  ) {}

  async discoverAndProcess(
    supportedSkills: string[],
    maxJobs = 3,
  ): Promise<FreelanceCycleReport[]> {
    const discovered: FreelanceJob[] = [];
    for (const src of this.sources) {
      const jobs = await src.fetchRecentJobs(10);
      discovered.push(...jobs);
    }

    const skillSet = new Set(supportedSkills.map((s) => s.toLowerCase()));
    const matching = discovered
      .filter((job) => job.requiredSkills.some((s) => skillSet.has(s.toLowerCase())))
      .slice(0, maxJobs);

    const reports: FreelanceCycleReport[] = [];
    for (const job of matching) {
      const work = await this.worker.executeJob(job);
      let learningTriggered = false;
      let learningOutcome: string | undefined;

      if (!work.ok || work.incompleteOrBlocked.length > 0) {
        learningTriggered = true;
        learningOutcome = await this.learnFromFailure(job, work);
      }

      const readyToSend = work.ok && work.incompleteOrBlocked.length === 0 && Boolean(work.draftDeliverable);
      const ownerSummary = this.formatOwnerReport(job, work, learningTriggered, learningOutcome);

      reports.push({
        job,
        workResult: work,
        readyForOwnerApprovalToSend: readyToSend,
        learningTriggered,
        learningOutcome,
        ownerSummary,
      });
    }

    return reports;
  }

  private async learnFromFailure(job: FreelanceJob, work: FreelanceWorkResult): Promise<string> {
    const now = new Date().toISOString();
    const reasons = work.incompleteOrBlocked.map((b) => `${b.item}: ${b.reason}`).join('; ');

    await this.memory.saveRecord({
      memoryId: randomUUID(),
      userId: this.userId,
      type: 'episodic',
      privacy: 'private',
      content: `Неудача по заказу "${job.title}" (${job.source}): ${reasons || work.failureCategory || 'неизвестно'}`,
      tags: ['freelance', 'failure-analysis', work.failureCategory ?? 'execution_error'],
      provenance: {
        sourceType: 'reflection',
        sourceRef: job.url,
        observedAt: now,
        confidence: 0.9,
        verified: true,
      },
      createdAt: now,
      updatedAt: now,
    });

    if (work.failureCategory === 'missing_tool' || work.failureCategory === 'execution_error') {
      const proposal: ImprovementProposal = {
        proposalId: randomUUID(),
        category: work.failureCategory === 'missing_tool' ? 'new_tool' : 'code_patch',
        title: `Устранить сбой для задач типа: ${job.requiredSkills.join(', ')}`,
        rationale: reasons || 'Повторяющийся сбой при выполнении фриланс-задачи',
        targetFiles: ['src/assistant/automation/freelance-worker-extensions.ts'],
        branchName: `osiris/learn-${Date.now()}`,
      };

      const res = await this.selfImprovement.prepareVerifiedImprovement(
        proposal,
        `// Auto-generated learning stub for: ${proposal.title}\n`,
        this.devRunner,
        false, // публикация PR всегда ждёт подтверждения владельца
      );
      return `Самообучение: ${res.status}${res.reason ? ` (${res.reason})` : ''}`;
    }

    return 'Урок зафиксирован в эпизодической памяти для уточнения будущих планов.';
  }

  private formatOwnerReport(
    job: FreelanceJob,
    work: FreelanceWorkResult,
    learningTriggered: boolean,
    learningOutcome?: string,
  ): string {
    const done = work.completedParts.length > 0 ? work.completedParts.join('; ') : 'ничего не завершено';
    const failed =
      work.incompleteOrBlocked.length > 0
        ? work.incompleteOrBlocked.map((b) => `${b.item} (${b.reason})`).join('; ')
        : 'проблем нет';

    return [
      `Заказ: ${job.title} [${job.source}]`,
      `Сделано: ${done}`,
      `Не сделано: ${failed}`,
      learningTriggered ? `Самообучение: ${learningOutcome}` : 'Самообучение не потребовалось',
      work.draftDeliverable ? 'Черновик результата готов и ждёт вашего подтверждения перед отправкой.' : 'Отправка заблокирована до доработки.',
    ].join(' | ');
  }
}
