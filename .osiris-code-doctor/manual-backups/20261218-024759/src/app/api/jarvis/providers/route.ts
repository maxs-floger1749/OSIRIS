import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';

interface ProviderRecord {
  id: string;
  name: string;
  apiBase: string;
  model: string;
  apiKey: string;
  enabled: boolean;
  lastStatus?: string;
  lastCheckedAt?: string;
}

const DATA_DIR = path.join(process.cwd(), '.osiris_data');
const PROVIDERS_FILE = path.join(DATA_DIR, 'providers.json');
const BRAIN_FILE = path.join(DATA_DIR, 'brain.json');
const ALL_FILE = path.join(DATA_DIR, 'training_pairs.jsonl');
const VERIFIED_FILE = path.join(DATA_DIR, 'training_pairs_verified.jsonl');

function loadProviders(): ProviderRecord[] {
  try {
    if (fs.existsSync(PROVIDERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PROVIDERS_FILE, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch { /* ignore */ }
  return [];
}

function saveProviders(list: ProviderRecord[]): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PROVIDERS_FILE, JSON.stringify(list, null, 2), { encoding: 'utf8', mode: 0o600 });
  try { fs.chmodSync(PROVIDERS_FILE, 0o600); } catch { /* Windows/Android fallback */ }
}

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 10) return '****';
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

function detectDefaults(apiKey: string, rawBase?: string, rawModel?: string) {
  let apiBase = (rawBase || '').trim().replace(/\/+$/, '');
  let model = (rawModel || '').trim();
  let name = 'Custom AI';

  if (apiKey.startsWith('sk-or-')) {
    name = 'OpenRouter';
    apiBase = apiBase || 'https://openrouter.ai/api/v1';
    model = model || 'meta-llama/llama-3.3-70b-instruct:free';
  } else if (apiKey.startsWith('gsk_')) {
    name = 'Groq';
    apiBase = apiBase || 'https://api.groq.com/openai/v1';
    model = model || 'llama-3.3-70b-versatile';
  } else if (apiKey.startsWith('sk-cvc-')) {
    name = 'TRIKLZ27';
    apiBase = apiBase || 'https://triklz27.ru/v1';
    model = model || 'claude-fable-5';
  } else if (apiBase.includes('deepseek')) {
    name = 'DeepSeek';
    model = model || 'deepseek-chat';
  } else if (apiBase.includes('openai') || apiKey.startsWith('sk-proj-')) {
    name = 'OpenAI';
    apiBase = apiBase || 'https://api.openai.com/v1';
    model = model || 'gpt-4o-mini';
  } else {
    apiBase = apiBase || 'https://api.openai.com/v1';
    model = model || 'gpt-4o-mini';
  }
  return { name, apiBase, model };
}

async function testProvider(apiBase: string, model: string, apiKey: string): Promise<{ ok: boolean; status: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${apiBase}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Ответь одним словом: OK' }],
        max_tokens: 12,
      }),
    });
    clearTimeout(timer);
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, status: `HTTP ${res.status}: ${txt.slice(0, 120)}` };
    }
    return { ok: true, status: 'Подключено и отвечает' };
  } catch (e) {
    return { ok: false, status: e instanceof Error ? e.message : 'Ошибка соединения' };
  }
}

export async function GET() {
  const list = loadProviders().map((p) => ({
    id: p.id,
    name: p.name,
    apiBase: p.apiBase,
    model: p.model,
    maskedKey: maskKey(p.apiKey),
    enabled: p.enabled,
    lastStatus: p.lastStatus,
    lastCheckedAt: p.lastCheckedAt,
  }));
  return NextResponse.json({
    ok: true,
    envApiConfigured: Boolean((process.env.JARVIS_API_KEY || '').trim()),
    providers: list,
  });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Некорректный JSON' }, { status: 400 });
  }

  const action = String(body.action || '');

  if (action === 'add') {
    const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    if (!apiKey) return NextResponse.json({ error: 'Вставь API-ключ' }, { status: 400 });

    const detected = detectDefaults(
      apiKey,
      typeof body.apiBase === 'string' ? body.apiBase : undefined,
      typeof body.model === 'string' ? body.model : undefined
    );
    const name = (typeof body.name === 'string' && body.name.trim()) || detected.name;
    const check = await testProvider(detected.apiBase, detected.model, apiKey);

    const list = loadProviders();
    const rec: ProviderRecord = {
      id: 'prv-' + Date.now(),
      name,
      apiBase: detected.apiBase,
      model: detected.model,
      apiKey,
      enabled: true,
      lastStatus: check.status,
      lastCheckedAt: new Date().toISOString(),
    };
    list.push(rec);
    saveProviders(list);

    return NextResponse.json({
      ok: true,
      connected: check.ok,
      status: check.status,
      provider: {
        id: rec.id,
        name: rec.name,
        apiBase: rec.apiBase,
        model: rec.model,
        maskedKey: maskKey(rec.apiKey),
        enabled: rec.enabled,
        lastStatus: rec.lastStatus,
      },
    });
  }

  if (action === 'delete') {
    const id = String(body.id || '');
    const next = loadProviders().filter((p) => p.id !== id);
    saveProviders(next);
    return NextResponse.json({ ok: true });
  }

  if (action === 'train') {
    const topic =
      (typeof body.topic === 'string' && body.topic.trim()) ||
      'продвинутое программирование, TypeScript, Next.js и ИИ-агенты';

    const pool: Array<{ name: string; apiBase: string; model: string; apiKey: string }> = loadProviders()
      .filter((p) => p.enabled)
      .map((p) => ({ name: p.name, apiBase: p.apiBase, model: p.model, apiKey: p.apiKey }));

    if (process.env.JARVIS_API_KEY) {
      pool.push({
        name: 'ENV',
        apiBase: (process.env.JARVIS_API_BASE || 'https://triklz27.ru/v1').replace(/\/+$/, ''),
        model: process.env.JARVIS_MODEL || 'claude-fable-5',
        apiKey: process.env.JARVIS_API_KEY.trim(),
      });
    }

    if (pool.length === 0) {
      return NextResponse.json({ error: 'Сначала добавь хотя бы один рабочий API-ключ.' }, { status: 400 });
    }

    let addedTotal = 0;
    const reports: string[] = [];

    for (const p of pool) {
      try {
        const res = await fetch(`${p.apiBase}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.apiKey}` },
          body: JSON.stringify({
            model: p.model,
            temperature: 0.6,
            messages: [
              {
                role: 'system',
                content:
                  'Сгенерируй СТРОГО валидный JSON-массив из 6 практических обучающих пар на русском. Без markdown: [{"q":"вопрос","a":"чёткий ответ","fact":"вывод до 140 символов"}]',
              },
              { role: 'user', content: `Тема: ${topic}` },
            ],
          }),
        });
        if (!res.ok) {
          reports.push(`${p.name}: HTTP ${res.status}`);
          continue;
        }
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data.choices?.[0]?.message?.content || '';
        const match = text.match(/\[[\s\S]*\]/);
        if (!match) {
          reports.push(`${p.name}: не JSON`);
          continue;
        }
        const items = JSON.parse(match[0]) as Array<{ q?: string; a?: string; fact?: string }>;
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        let brain = { memories: [], tasks: [], learned: [], knowledge: [] as any[], trainingPairs: 0, verifiedPairs: 0, history: [], nextTaskId: 1 };
        if (fs.existsSync(BRAIN_FILE)) {
          try { brain = { ...brain, ...JSON.parse(fs.readFileSync(BRAIN_FILE, 'utf8')) }; } catch { /* ignore */ }
        }
        let added = 0;
        for (const it of items) {
          if (!it?.q || !it?.a) continue;
          const rec = {
            messages: [
              { role: 'system', content: 'Ты OSIRIS — автономный ИИ-ассистент в стиле Джарвиса.' },
              { role: 'user', content: String(it.q).trim() },
              { role: 'assistant', content: String(it.a).trim() },
            ],
            topic,
            teacher: `${p.name}:${p.model}`,
            score: 9,
            ts: new Date().toISOString(),
          };
          fs.appendFileSync(ALL_FILE, JSON.stringify(rec) + '\n', 'utf8');
          fs.appendFileSync(VERIFIED_FILE, JSON.stringify(rec) + '\n', 'utf8');
          brain.trainingPairs += 1;
          brain.verifiedPairs += 1;
          if (it.fact) {
            brain.knowledge.push({
              id: `hub-${Date.now()}-${added}`,
              fact: String(it.fact).trim().slice(0, 180),
              score: 9,
              teacher: `${p.name}:${p.model}`,
              student: 'osiris-jarvis',
              createdAt: new Date().toISOString(),
            });
          }
          added += 1;
        }
        if (brain.knowledge.length > 300) brain.knowledge = brain.knowledge.slice(-300);
        fs.writeFileSync(BRAIN_FILE, JSON.stringify(brain, null, 2), 'utf8');
        addedTotal += added;
        reports.push(`${p.name}: +${added} пар`);
      } catch (e) {
        reports.push(`${p.name}: ${e instanceof Error ? e.message : 'ошибка'}`);
      }
    }

    return NextResponse.json({ ok: true, addedTotal, reports });
  }

  return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 });
}
