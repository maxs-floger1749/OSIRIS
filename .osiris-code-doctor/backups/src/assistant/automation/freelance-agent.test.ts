import { describe, expect, it } from 'vitest';
import {
  FreelanceAutonomousAgent,
  type FreelanceSourceAdapter,
  type FreelanceWorker,
  type MemoryWriter,
} from './freelance-agent';
import { SelfImprovementEngine, type DevSandboxRunner } from '../self/improvement-engine';
import type { MemoryRecord } from '../memory/memory-contract';

describe('FreelanceAutonomousAgent', () => {
  it('reports what succeeded/failed and triggers self-learning on failure', async () => {
    const savedMemories: MemoryRecord[] = [];
    const memory: MemoryWriter = {
      async saveRecord(r) { savedMemories.push(r); },
    };

    const source: FreelanceSourceAdapter = {
      sourceName: 'PublicFeed',
      async fetchRecentJobs() {
        return [
          {
            jobId: 'j1',
            source: 'PublicFeed',
            title: 'Парсинг и анализ PDF-отчёта',
            description: 'Извлечь таблицы из PDF',
            url: 'https://example.com/job/1',
            requiredSkills: ['pdf', 'typescript'],
            publishedAt: new Date().toISOString(),
          },
        ];
      },
    };

    const worker: FreelanceWorker = {
      async executeJob(job) {
        return {
          jobId: job.jobId,
          ok: false,
          completedParts: ['Скачан и проверен заголовок документа'],
          incompleteOrBlocked: [{ item: 'Извлечение таблиц', reason: 'Отсутствует адаптер OCR для сканов' }],
          failureCategory: 'missing_tool',
        };
      },
    };

    const devRunner: DevSandboxRunner = {
      async createBranch() {},
      async applyPatch() {},
      async runTypecheckAndTests() { return { ok: true, summary: 'tsc & vitest passed' }; },
      async openPullRequest() { return { prUrl: 'https://github.com/simplifaisoul/osiris/pull/10' }; },
    };

    const agent = new FreelanceAutonomousAgent(
      [source],
      worker,
      memory,
      new SelfImprovementEngine(),
      devRunner,
      'user-1',
    );

    const reports = await agent.discoverAndProcess(['typescript'], 2);
    expect(reports).toHaveLength(1);
    expect(reports[0].readyForOwnerApprovalToSend).toBe(false);
    expect(reports[0].learningTriggered).toBe(true);
    expect(reports[0].learningOutcome).toContain('awaiting_owner_approval');
    expect(reports[0].ownerSummary).toContain('Сделано: Скачан и проверен заголовок документа');
    expect(reports[0].ownerSummary).toContain('Не сделано: Извлечение таблиц');
    expect(savedMemories).toHaveLength(1);
    expect(savedMemories[0].type).toBe('episodic');
  });
});
