import type { PlannedAction, TaskPlanner } from './orchestrator';
import type { AssistantTask } from './task-types';
import type { ToolRegistry } from './tool-registry';

export type PlannerMode = 'local' | 'ollama' | 'coop' | 'api';

export interface OllamaPlannerConfig {
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
}

export class OllamaTaskPlanner implements TaskPlanner {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly config: OllamaPlannerConfig = {},
  ) {}

  async plan(task: AssistantTask): Promise<PlannedAction[]> {
    const baseUrl = (this.config.baseUrl ?? process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434').replace(/\\/+$/, '');
    const model = this.config.model ?? process.env.OLLAMA_MODEL ?? 'qwen2.5:3b';
    const tools = this.registry.list();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 60_000);

    try {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          messages: [
            {
              role: 'system',
              content: [
                'Ты локальный планировщик задач OSIRIS. Верни только JSON-массив шагов формата [{"title":"...","toolName":"...","input":{}}].',
                'Используй только инструменты из списка. Не выдумывай инструменты. Если задача не требует инструмента, верни [].',
                'Не выполняй действия и не утверждай, что они выполнены. Только составь план.',
                `Доступные инструменты: ${JSON.stringify(tools)}`,
              ].join('\\n'),
            },
            { role: 'user', content: `Задача: ${task.prompt}` },
          ],
          options: { temperature: 0.1 },
        }),
      });

      if (!response.ok) throw new Error(`Ollama planner HTTP ${response.status}`);
      const payload = (await response.json()) as { message?: { content?: string } };
      const raw = payload.message?.content;
      if (typeof raw !== 'string' || !raw.trim()) throw new Error('Ollama planner returned an empty response');

      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) throw new Error('Ollama planner returned non-array JSON');
      if (parsed.length > 10) throw new Error('Ollama planner exceeded the 10-step limit');

      const available = new Set(tools.map((tool) => tool.name));
      return parsed.map((item, index) => {
        if (!item || typeof item !== 'object') throw new Error(`Invalid planner step at index ${index}`);
        const candidate = item as Record<string, unknown>;
        if (typeof candidate.title !== 'string' || typeof candidate.toolName !== 'string') {
          throw new Error(`Planner step ${index} is missing title or toolName`);
        }
        if (!available.has(candidate.toolName)) throw new Error(`Planner selected unavailable tool: ${candidate.toolName}`);
        if (candidate.input !== undefined && (!candidate.input || typeof candidate.input !== 'object' || Array.isArray(candidate.input))) {
          throw new Error(`Planner input for step ${index} must be an object`);
        }
        return {
          title: candidate.title.slice(0, 140),
          toolName: candidate.toolName,
          input: (candidate.input ?? {}) as Record<string, unknown>,
        };
      });
    } finally {
      clearTimeout(timer);
    }
  }
}

export class RoutedTaskPlanner implements TaskPlanner {
  constructor(
    private readonly mode: PlannerMode,
    private readonly local: TaskPlanner,
    private readonly cloud?: TaskPlanner,
  ) {}

  async plan(task: AssistantTask): Promise<PlannedAction[]> {
    if (this.mode === 'api') {
      if (!this.cloud) throw new Error('API planner mode requires a configured cloud planner');
      return this.cloud.plan(task);
    }
    if (this.mode === 'coop' && this.cloud) {
      try {
        return await this.local.plan(task);
      } catch {
        return this.cloud.plan(task);
      }
    }
    return this.local.plan(task);
  }
}
