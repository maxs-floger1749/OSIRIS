import type { PlannedAction, TaskPlanner } from './orchestrator';
import type { AssistantTask } from './task-types';
import type { ToolRegistry } from './tool-registry';
import type { FreelanceJob, FreelanceWorker, FreelanceWorkResult } from '../automation/freelance-agent';

export interface GeminiClientConfig {
  apiKey: string;
  model?: string;
}

async function callGeminiJson(config: GeminiClientConfig, systemPrompt: string, userPrompt: string): Promise<string> {
  const model = config.model ?? 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = (await res.json()) as any;
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Empty Gemini response');
  }
  return text;
}

export class LlmTaskPlanner implements TaskPlanner {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly config: GeminiClientConfig,
  ) {}

  async plan(task: AssistantTask): Promise<PlannedAction[]> {
    const tools = this.registry.list();
    const systemPrompt = [
      'Ты планировщик задач OSIRIS. Верни JSON-массив шагов: [{"title":"...","toolName":"...","input":{}}].',
      'Используй ТОЛЬКО инструменты из списка доступных. Не придумывай несуществующие toolName.',
      `Доступные инструменты: ${JSON.stringify(tools)}`,
    ].join('\n');

    const raw = await callGeminiJson(this.config, systemPrompt, `Задача пользователя: ${task.prompt}`);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      throw new Error('Planner returned non-array JSON');
    }
    return parsed
      .filter((item): item is PlannedAction => Boolean(item && typeof item.toolName === 'string' && typeof item.title === 'string'))
      .map((item) => ({
        title: item.title.slice(0, 140),
        toolName: item.toolName,
        input: item.input && typeof item.input === 'object' ? item.input : {},
      }));
  }
}

export class LlmFreelanceWorker implements FreelanceWorker {
  constructor(private readonly config: GeminiClientConfig) {}

  async executeJob(job: FreelanceJob): Promise<FreelanceWorkResult> {
    const systemPrompt = [
      'Ты автономный исполнитель OSIRIS. Оцени и выполни фриланс-задачу честно.',
      'Если не хватает данных, доступа или инструментов — прямо перечисли в incompleteOrBlocked и поставь ok=false.',
      'Формат JSON: {"ok":boolean,"completedParts":string[],"incompleteOrBlocked":[{"item":string,"reason":string}],"draftDeliverable":string,"failureCategory":"missing_tool"|"insufficient_knowledge"|"spec_ambiguity"|"execution_error"}',
    ].join('\n');

    try {
      const raw = await callGeminiJson(
        this.config,
        systemPrompt,
        `Заказ: ${job.title}\nНавыки: ${job.requiredSkills.join(', ')}\nОписание: ${job.description}`,
      );
      const parsed = JSON.parse(raw) as Partial<FreelanceWorkResult>;
      return {
        jobId: job.jobId,
        ok: Boolean(parsed.ok),
        completedParts: Array.isArray(parsed.completedParts) ? parsed.completedParts : [],
        incompleteOrBlocked: Array.isArray(parsed.incompleteOrBlocked) ? parsed.incompleteOrBlocked : [],
        draftDeliverable: typeof parsed.draftDeliverable === 'string' ? parsed.draftDeliverable : undefined,
        failureCategory: parsed.failureCategory,
      };
    } catch (err) {
      return {
        jobId: job.jobId,
        ok: false,
        completedParts: [],
        incompleteOrBlocked: [
          { item: 'Выполнение LLM-плана', reason: err instanceof Error ? err.message : String(err) },
        ],
        failureCategory: 'execution_error',
      };
    }
  }
}
