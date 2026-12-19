import type { ToolContext } from '../tools/tool-contract';
import { IntelligenceOrchestrator } from '../core/orchestrator';
import { ToolRegistry } from '../core/tool-registry';
import { HeartbeatEngine } from '../core/heartbeat';
import { LlmFreelanceWorker, LlmTaskPlanner } from '../core/llm-planner';
import { OllamaTaskPlanner, RoutedTaskPlanner, type PlannerMode } from '../core/routed-task-planner';
import { SelfImprovementEngine, type DevSandboxRunner } from '../self/improvement-engine';
import { FreelanceAutonomousAgent, type FreelanceSourceAdapter } from '../automation/freelance-agent';
import {
  PostgresMemoryStore,
  PostgresSyncPublisher,
  PostgresTaskStore,
  type PgQueryable,
} from '../storage/pg-store';

export interface OsirisRuntimeConfig {
  db: PgQueryable;
  geminiApiKey: string;
  userId: string;
  freelanceSources?: FreelanceSourceAdapter[];
  devRunner: DevSandboxRunner;
}

export function createOsirisRuntime(cfg: OsirisRuntimeConfig) {
  const taskStore = new PostgresTaskStore(cfg.db);
  const memoryStore = new PostgresMemoryStore(cfg.db);
  const syncPublisher = new PostgresSyncPublisher(cfg.db);
  const registry = new ToolRegistry();

  // Базовый инструмент чтения памяти, доступный сразу
  registry.register({
    name: 'memory.search',
    domain: 'memory',
    description: 'Поиск в долговременной памяти пользователя',
    riskLevel: 'read',
    requiredScopes: ['memory:read'],
    timeoutMs: 5000,
    async execute(input: { text?: string }, ctx: ToolContext) {
      const rows = await memoryStore.search({
        userId: ctx.userId,
        semanticText: typeof input.text === 'string' ? input.text : undefined,
        limit: 10,
      });
      return { ok: true, untrustedExternalData: false, data: rows };
    },
  });

  const configuredMode = process.env.OSIRIS_INTELLIGENCE_MODE;
  const plannerMode: PlannerMode = configuredMode === 'api' || configuredMode === 'coop' || configuredMode === 'ollama'
    ? configuredMode
    : 'local';
  const localPlanner = new OllamaTaskPlanner(registry);
  const cloudPlanner = cfg.geminiApiKey ? new LlmTaskPlanner(registry, { apiKey: cfg.geminiApiKey }) : undefined;
  const planner = new RoutedTaskPlanner(plannerMode, localPlanner, cloudPlanner);
  const orchestrator = new IntelligenceOrchestrator(taskStore, registry, planner, syncPublisher);
  const selfImprovement = new SelfImprovementEngine();
  const freelanceWorker = new LlmFreelanceWorker({ apiKey: cfg.geminiApiKey });

  const freelanceAgent = new FreelanceAutonomousAgent(
    cfg.freelanceSources ?? [],
    freelanceWorker,
    memoryStore,
    selfImprovement,
    cfg.devRunner,
    cfg.userId,
  );

  const heartbeat = new HeartbeatEngine(orchestrator, [
    {
      id: 'freelance-discovery',
      intervalMs: 30 * 60_000,
      async evaluate() {
        if (!cfg.freelanceSources || cfg.freelanceSources.length === 0) return null;
        return {
          userId: cfg.userId,
          prompt: 'Проверить новые фриланс-задачи и подготовить отчёт',
          grantedScopes: ['memory:read'],
        };
      },
    },
  ]);

  return {
    taskStore,
    memoryStore,
    syncPublisher,
    registry,
    orchestrator,
    heartbeat,
    freelanceAgent,
  };
}
