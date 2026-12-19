import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createIntelligencePlan, mayUseCloudFallback } from '@/lib/jarvis/intelligence';

interface MemoryItem {
  id: string;
  text: string;
  createdAt: string;
}

interface TaskItem {
  id: number;
  title: string;
  done: boolean;
  createdAt: string;
}

interface LearnedRule {
  trigger: string;
  reply: string;
  createdAt: string;
}

interface KnowledgeEntry {
  id: string;
  status?: 'candidate' | 'verified' | 'rejected';
  fact: string;
  score: number;
  teacher: string;
  student: string;
  createdAt: string;
}

interface WebSource {
  title: string;
  url: string;
  snippet: string;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source: string;
  sources?: WebSource[];
  learnedBy?: string;
  qualityScore?: number;
  createdAt: string;
}

interface BrainState {
  memories: MemoryItem[];
  tasks: TaskItem[];
  learned: LearnedRule[];
  knowledge: KnowledgeEntry[];
  trainingPairs: number;
  verifiedPairs: number;
  history: ChatEntry[];
  nextTaskId: number;
}

const DATA_DIR = path.join(process.cwd(), '.osiris_data');
const BRAIN_FILE = path.join(DATA_DIR, 'brain.json');
const ALL_DATASET_FILE = path.join(DATA_DIR, 'training_pairs.jsonl');
const VERIFIED_DATASET_FILE = path.join(DATA_DIR, 'training_pairs_verified.jsonl');
const CANDIDATE_DATASET_FILE = path.join(DATA_DIR, 'training_pairs_candidates.jsonl');

function loadBrain(): BrainState {
  try {
    if (fs.existsSync(BRAIN_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BRAIN_FILE, 'utf8')) as Partial<BrainState>;
      return {
        memories: Array.isArray(parsed.memories) ? parsed.memories : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        learned: Array.isArray(parsed.learned) ? parsed.learned : [],
        knowledge: Array.isArray(parsed.knowledge) ? parsed.knowledge : [],
        trainingPairs: typeof parsed.trainingPairs === 'number' ? parsed.trainingPairs : 0,
        verifiedPairs: typeof parsed.verifiedPairs === 'number' ? parsed.verifiedPairs : 0,
        history: Array.isArray(parsed.history) ? parsed.history : [],
        nextTaskId: typeof parsed.nextTaskId === 'number' ? parsed.nextTaskId : 1,
      };
    }
  } catch {
    // Recreate clean state
  }
  return {
    memories: [],
    tasks: [],
    learned: [],
    knowledge: [],
    trainingPairs: 0,
    verifiedPairs: 0,
    history: [
      {
        id: 'welcome',
        role: 'assistant',
        text: 'OSIRIS на связи. Общайся со мной как с обычным ИИ — я вижу живой статус системы, погоду, задачи, память и свежие новости из сети. А чтобы активно обучить твою локальную модель новой теме, напиши: «обучи мою ии: <тема>».',
        source: 'system',
        createdAt: new Date().toISOString(),
      },
    ],
    nextTaskId: 1,
  };
}

function saveBrain(state: BrainState): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (state.history.length > 140) state.history = state.history.slice(-140);
  if (state.knowledge.length > 300) state.knowledge = state.knowledge.slice(-300);
  fs.writeFileSync(BRAIN_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function appendJsonl(filePath: string, payload: unknown): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(filePath, JSON.stringify(payload) + '\n', 'utf8');
  } catch {
    // Non-fatal
  }
}

function countHumanVerifiedPairs(): number {
  try {
    if (!fs.existsSync(VERIFIED_DATASET_FILE)) return 0;
    return fs.readFileSync(VERIFIED_DATASET_FILE, 'utf8').split(/\r?\n/).filter((line) => {
      if (!line.trim()) return false;
      try {
        const record = JSON.parse(line) as { status?: unknown; verifiedBy?: unknown; verifiedAt?: unknown };
        return record.status === 'verified' && typeof record.verifiedBy === 'string' && Boolean(record.verifiedBy.trim()) &&
          typeof record.verifiedAt === 'string' && Boolean(record.verifiedAt.trim());
      } catch {
        return false;
      }
    }).length;
  } catch {
    return 0;
  }
}

function cleanHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSystemSnapshot(state: BrainState): string {
  const totalMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeMb = Math.round(os.freemem() / 1024 / 1024);
  const uptimeMin = Math.round(os.uptime() / 60);
  return [
    `Платформа: ${os.platform()} (${os.arch()}), Node ${process.version}`,
    `ОЗУ: ${totalMb - freeMb} МБ занято из ${totalMb} МБ (свободно ${freeMb} МБ)`,
    `Аптайм системы: ${uptimeMin} мин.`,
    `Ollama URL: ${process.env.OLLAMA_URL || 'http://127.0.0.1:11434'} (${process.env.OLLAMA_MODEL || 'qwen2.5:3b'})`,
    `Облачный ИИ-учитель: ${process.env.JARVIS_API_KEY ? `подключён (${process.env.JARVIS_MODEL || 'claude-fable-5'})` : 'не настроен'}`,
    `Память: ${state.memories.length} записей | Активных задач: ${state.tasks.filter((t) => !t.done).length}`,
    `Датасет для обучения своей ИИ: ${countHumanVerifiedPairs()} проверенных пар (всего ${state.trainingPairs})`,
  ].join('\n');
}

async function fetchWeather(city: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=3&lang=ru`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    if (!text || text.toLowerCase().includes('unknown location')) return null;
    return text;
  } catch {
    return null;
  }
}


const CURRICULUM_FILE = path.join(DATA_DIR, 'curriculum.json');

function queueTopicForAutoLearning(topic: string): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    let cur = { index: 0, topics: [] as string[], completed: [] as any[] };
    if (fs.existsSync(CURRICULUM_FILE)) {
      cur = { ...cur, ...JSON.parse(fs.readFileSync(CURRICULUM_FILE, 'utf8')) };
    }
    const clean = topic.trim().slice(0, 80);
    if (clean && !cur.topics.includes(clean)) {
      cur.topics.push(clean);
      fs.writeFileSync(CURRICULUM_FILE, JSON.stringify(cur, null, 2), 'utf8');
    }
  } catch { /* non-fatal */ }
}

function isUncertainReply(text: string): boolean {
  return /(не знаю|нет доступа|нет информации|не могу проверить|не хватает данных|не располагаю|не удалось найти|затрудняюсь ответить)/i.test(text);
}

async function learnFromRuSources(query: string): Promise<WebSource[]> {
  const out: WebSource[] = [];
  // 1. Хабр RSS (RU)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://habr.com/ru/rss/search/?q=${encodeURIComponent(query)}&order_by=relevance&target_type=posts&fl=ru`,
      { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    clearTimeout(timer);
    if (res.ok) {
      const xml = await res.text();
      const rx = /<item>([\s\S]*?)<\/item>/g;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(xml)) !== null && out.length < 3) {
        const b = m[1];
        const tM = b.match(/<title>([\s\S]*?)<\/title>/);
        const lM = b.match(/<link>([\s\S]*?)<\/link>/);
        const dM = b.match(/<description>([\s\S]*?)<\/description>/);
        if (tM && lM) {
          out.push({
            title: cleanHtml(tM[1].replace(/<!\[CDATA\[|\]\]>/g, '')),
            url: cleanHtml(lM[1]),
            snippet: dM ? cleanHtml(dM[1].replace(/<!\[CDATA\[|\]\]>/g, '')).slice(0, 260) : '',
          });
        }
      }
    }
  } catch { /* ignore */ }

  // 2. Википедия (RU)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const sRes = await fetch(
      `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=2`,
      { signal: controller.signal, headers: { 'User-Agent': 'OSIRIS-RuLearner/1.0' } }
    );
    clearTimeout(timer);
    if (sRes.ok) {
      const data = (await sRes.json()) as { query?: { search?: Array<{ title?: string }> } };
      for (const h of data?.query?.search || []) {
        if (!h.title) continue;
        const sumRes = await fetch(
          `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title)}`,
          { headers: { 'User-Agent': 'OSIRIS-RuLearner/1.0' } }
        );
        if (!sumRes.ok) continue;
        const sum = (await sumRes.json()) as { extract?: string; content_urls?: { desktop?: { page?: string } } };
        if (sum.extract) {
          out.push({
            title: `Википедия: ${h.title}`,
            url: sum.content_urls?.desktop?.page || `https://ru.wikipedia.org/wiki/${encodeURIComponent(h.title)}`,
            snippet: sum.extract.slice(0, 320),
          });
        }
      }
    }
  } catch { /* ignore */ }

  return out;
}

function shouldSearchWeb(msg: string, webEnabled: boolean): boolean {
  if (!webEnabled) return false;
  return /(поиск|найди|поищи|загугли|search|новости|свеж|актуальн|курс|цена|сколько стоит|прогноз|когда выш|кто сейчас|сегодня|вчера|2025|2026)/i.test(
    msg
  );
}

async function searchWeb(rawQuery: string): Promise<WebSource[]> {
  const query = rawQuery.replace(/^(поиск|найди|поищи|загугли|search)\s*:?\s*/i, '').trim() || rawQuery;

  // 1. Optional self-hosted SearXNG
  const searxUrl = (process.env.SEARXNG_URL || '').replace(/\/+$/, '');
  if (searxUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${searxUrl}/search?q=${encodeURIComponent(query)}&format=json&language=ru`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
        const items = (data.results || []).slice(0, 5).map((r) => ({
          title: cleanHtml(r.title || 'Результат'),
          url: r.url || '',
          snippet: cleanHtml(r.content || '').slice(0, 260),
        }));
        if (items.length > 0) return items.filter((i) => i.url);
      }
    } catch {
      // Fallback
    }
  }

  // 2. Google News RSS (keyless, fast, zero CAPTCHA for Russian news/fresh topics)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const rssRes = await fetch(
      `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ru&gl=RU&ceid=RU:ru`,
      { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    clearTimeout(timer);
    if (rssRes.ok) {
      const xml = await rssRes.text();
      const items: WebSource[] = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/g;
      let im: RegExpExecArray | null;
      while ((im = itemRegex.exec(xml)) !== null && items.length < 5) {
        const block = im[1];
        const titleM = block.match(/<title>([\s\S]*?)<\/title>/);
        const linkM = block.match(/<link>([\s\S]*?)<\/link>/);
        const pubM = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
        if (titleM && linkM) {
          items.push({
            title: cleanHtml(titleM[1].replace(/<!\[CDATA\[|\]\]>/g, '')),
            url: cleanHtml(linkM[1]),
            snippet: pubM ? `Опубликовано: ${cleanHtml(pubM[1])}` : '',
          });
        }
      }
      if (items.length > 0) return items;
    }
  } catch {
    // Fallback
  }

  // 3. DuckDuckGo HTML fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36' },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const html = await res.text();
    const results: WebSource[] = [];
    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m: RegExpExecArray | null;
    while ((m = linkRegex.exec(html)) !== null && results.length < 5) {
      let href = m[1];
      const uddg = href.match(/uddg=([^&]+)/);
      if (uddg) {
        try {
          href = decodeURIComponent(uddg[1]);
        } catch {
          // Keep raw
        }
      }
      results.push({ title: cleanHtml(m[2]), url: href, snippet: '' });
    }
    return results;
  } catch {
    return [];
  }
}

async function pingOllama(baseUrl: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function resolveOllamaModel(baseUrl: string): Promise<string | null> {
  const preferred = (process.env.OLLAMA_MODEL || 'osiris-jarvis').trim();
  const fallback = (process.env.OLLAMA_BASE_MODEL || 'qwen2.5:3b').trim();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const names = (data.models || []).map((m) => m.name || '').filter(Boolean);
    if (names.length === 0) return null;
    if (names.some((n) => n === preferred || n.startsWith(preferred + ':'))) return preferred;
    if (names.some((n) => n === fallback || n.startsWith(fallback + ':'))) return fallback;
    return names[0];
  } catch {
    return null;
  }
}

async function callOllama(messages: Array<{ role: string; content: string }>, timeoutMs = 60000): Promise<{ text: string; source: string } | null> {
  const baseUrl = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const model = await resolveOllamaModel(baseUrl);
  if (!model) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ model, stream: false, messages }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    const text = data.message?.content?.trim();
    return text ? { text, source: `ollama:${model}` } : null;
  } catch {
    return null;
  }
}

async function callCloudApi(
  messages: Array<{ role: string; content: string }>,
  timeoutMs = 50000
): Promise<{ text: string; source: string } | { error: string } | null> {
  const apiBase = (process.env.JARVIS_API_BASE || 'https://triklz27.ru/v1').replace(/\/+$/, '');
  const apiKey = (process.env.JARVIS_API_KEY || '').trim();
  const model = (process.env.JARVIS_MODEL || 'claude-fable-5').trim();
  if (!apiKey) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${apiBase}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({ model, messages, temperature: 0.6 }),
    });
    clearTimeout(timer);
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { error: `API HTTP ${res.status}: ${errText.slice(0, 160)}` };
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text ? { text, source: `api:${model}` } : null;
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Ошибка API' };
  }
}

// Local candidate generator: Ollama creates examples for later human review.
// Generated examples are never marked verified and never change model weights.
async function runCurriculumTraining(topic: string, state: BrainState): Promise<{ text: string; source: string }> {
  const prompt = [
    {
      role: 'system',
      content:
        'Ты генератор учебного датасета для локальной нейросети OSIRIS (Ollama). Сгенерируй СТРОГО JSON-массив из 8 качественных обучающих пар на русском по заданной теме. Формат без markdown: [{"q":"вопрос","a":"чёткий полезный ответ","fact":"краткий вывод до 120 символов"}]',
    },
    { role: 'user', content: `Тема обучения: ${topic}` },
  ];

  const teacherRes = await callOllama(prompt, 60000);
  if (!teacherRes || 'error' in teacherRes) {
    return {
      text: `Не удалось запустить обучение по теме «${topic}»: учитель-ИИ сейчас недоступен.`,
      source: 'local-fallback',
    };
  }

  const jsonMatch = teacherRes.text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    return { text: `Учитель ответил не в формате датасета. Попробуй переформулировать тему «${topic}».`, source: teacherRes.source };
  }

  try {
    const items = JSON.parse(jsonMatch[0]) as Array<{ q?: string; a?: string; fact?: string }>;
    let added = 0;
    for (const item of items.slice(0, 8)) {
      if (typeof item.q !== 'string' || typeof item.a !== 'string' || !item.q.trim() || !item.a.trim()) continue;
      const question = item.q.trim().slice(0, 2000);
      const answer = item.a.trim().slice(0, 4000);
      const rec = {
        messages: [
          { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
          { role: 'user', content: question },
          { role: 'assistant', content: answer },
        ],
        topic,
        teacher: teacherRes.source,
        score: 0,
        status: 'candidate',
        ts: new Date().toISOString(),
      };
      appendJsonl(CANDIDATE_DATASET_FILE, rec);
      state.trainingPairs += 1;
      added += 1;
    }
    return {
      text: `Подготовил кандидатов для будущей проверки по теме «${topic}».\n• Новых кандидатов: ${added}\n• Проверенных пар: ${countHumanVerifiedPairs()}\n• Весы модели не менялись. Кандидаты не считаются обучением и не попали в проверенный датасет.`,
      source: teacherRes.source,
    };
  } catch {
    return { text: `Не удалось разобрать учебные пары по теме «${topic}».`, source: teacherRes.source };
  }
}

async function judgeAndLearnInBackground(entryId: string, userMsg: string, teacherReply: string, teacherSource: string): Promise<void> {
  try {
    const judgePrompt = [
      {
        role: 'system',
        content: 'Оцени ответ и выдели 1 короткий факт. Строго JSON: {"score": 1-10, "lesson": "факт до 160 символов или NONE"}.',
      },
      { role: 'user', content: `Вопрос: ${userMsg}\nОтвет: ${teacherReply}` },
    ];
    let studentName = 'shared-judge';
    let rawJudge: string | null = null;
    if (teacherSource.startsWith('api:')) {
      const r = await callOllama(judgePrompt, 20000);
      if (r) { studentName = r.source; rawJudge = r.text; }
    } else if (teacherSource.startsWith('ollama:')) {
      const r = await callCloudApi(judgePrompt, 20000);
      if (r && !('error' in r)) { studentName = r.source; rawJudge = r.text; }
    }

    let score = 0;
    if (rawJudge) {
      const m = rawJudge.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          const parsed = JSON.parse(m[0]) as { score?: unknown };
          if (typeof parsed.score === 'number') score = Math.max(1, Math.min(10, Math.round(parsed.score)));
        } catch { /* keep default */ }
      }
    }

    const record = {
      messages: [
        { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
        { role: 'user', content: userMsg },
        { role: 'assistant', content: teacherReply },
      ],
      teacher: teacherSource,
      judge: studentName,
      score,
      ts: new Date().toISOString(),
    };
    appendJsonl(ALL_DATASET_FILE, { ...record, status: score >= 7 ? 'candidate' : 'unreviewed' });
    if (score >= 7) appendJsonl(CANDIDATE_DATASET_FILE, { ...record, status: 'candidate' });

    const latest = loadBrain();
    latest.trainingPairs += 1;
    const target = latest.history.find((h) => h.id === entryId);
    if (target) {
      target.qualityScore = score;
      target.learnedBy = score >= 7 ? `${studentName} (кандидат, нужна проверка)` : `${studentName} (не прошёл оценку)`;
    }
    saveBrain(latest);
  } catch { /* non-fatal */ }
}

function buildSystemPrompt(state: BrainState, liveContext: string, webSources: WebSource[]): string {
  const mem = state.memories.slice(-15).map((m) => `- ${m.text}`).join('\n');
  const tasks = state.tasks.slice(-15).map((t) => `- ${t.done ? '[готово]' : '[активно]'} #${t.id} ${t.title}`).join('\n');
  const shared = state.knowledge.filter((k) => k.status === 'verified').slice(-20).map((k) => `- ${k.fact}`).join('\n');
  const web = webSources.map((s, i) => `[${i + 1}] ${s.title} (${s.url})\n${s.snippet}`).join('\n\n');

  return [
    'Ты — OSIRIS, живой, умный, спокойный персональный ИИ-ассистент в стиле Джарвиса.',
    'Всегда отвечай естественно по-русски, как реальный сильный ИИ — опирайся на живые данные ниже, не говори шаблонно и не утверждай, что у тебя нет доступа, если данные переданы ниже.',
    `\n[Живое состояние системы прямо сейчас]\n${getSystemSnapshot(state)}`,
    mem ? `\n[Долгая память пользователя]\n${mem}` : '\n[Долгая память пользователя]\nПока записей нет.',
    tasks ? `\n[Задачи пользователя]\n${tasks}` : '\n[Задачи пользователя]\nАктивных задач сейчас нет.',
    shared ? `\n[Накопленный и проверенный опыт]\n${shared}` : '',
    liveContext ? `\n[Дополнительные живые данные для этого запроса]\n${liveContext}` : '',
    web ? `\n[Свежие результаты поиска из интернета]\n${web}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}


const LAST_SEEN_FILE = path.join(DATA_DIR, 'last_seen.json');

interface LastSeen {
  at: string;
  verifiedPairs: number;
  knowledgeCount: number;
}

function loadLastSeen(state: BrainState): LastSeen {
  try {
    if (fs.existsSync(LAST_SEEN_FILE)) {
      return JSON.parse(fs.readFileSync(LAST_SEEN_FILE, 'utf8')) as LastSeen;
    }
  } catch { /* ignore */ }
  return { at: new Date(0).toISOString(), verifiedPairs: countHumanVerifiedPairs(), knowledgeCount: state.knowledge.length };
}

function saveLastSeen(state: BrainState): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    LAST_SEEN_FILE,
    JSON.stringify({ at: new Date().toISOString(), verifiedPairs: countHumanVerifiedPairs(), knowledgeCount: state.knowledge.length }, null, 2),
    'utf8'
  );
}

function buildAwayReport(state: BrainState) {
  const seen = loadLastSeen(state);
  const newPairs = Math.max(0, countHumanVerifiedPairs() - (seen.verifiedPairs || 0));
  const seenTime = new Date(seen.at || 0).getTime();
  const recentFacts = state.knowledge
    .filter((k) => k.status === 'verified' && new Date(k.createdAt || 0).getTime() > seenTime)
    .slice(-5);

  if (newPairs <= 0 && recentFacts.length === 0) return null;

  let topics: string[] = [];
  try {
    if (fs.existsSync(CURRICULUM_FILE)) {
      const cur = JSON.parse(fs.readFileSync(CURRICULUM_FILE, 'utf8')) as { completed?: Array<{ topic?: string; at?: string }> };
      topics = Array.from(
        new Set(
          (cur.completed || [])
            .filter((c) => new Date(c.at || 0).getTime() > seenTime && c.topic)
            .map((c) => String(c.topic))
        )
      ).slice(-4);
    }
  } catch { /* ignore */ }

  return {
    newPairs,
    newFacts: recentFacts.length,
    topics,
    highlights: recentFacts.slice(-3).map((f) => f.fact),
  };
}

export async function GET() {
  const state = loadBrain();
  const ollamaUrl = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const ollamaOnline = await pingOllama(ollamaUrl);
  const apiConfigured = Boolean((process.env.JARVIS_API_KEY || '').trim());

  return NextResponse.json({
    ok: true,
    brains: {
      ollamaOnline,
      ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
      apiConfigured,
      apiModel: process.env.JARVIS_MODEL || 'claude-fable-5',
      searxConfigured: Boolean((process.env.SEARXNG_URL || '').trim()),
    },
    stats: {
      memories: state.memories.length,
      tasksActive: state.tasks.filter((t) => !t.done).length,
      knowledge: state.knowledge.length,
      verifiedPairs: countHumanVerifiedPairs(),
      trainingPairs: state.trainingPairs,
    },
    awayReport: buildAwayReport(state),
    history: state.history,
  });
}

export async function PATCH() {
  const state = loadBrain();
  saveLastSeen(state);
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request) {
  let body: { message?: unknown; mode?: unknown; webSearch?: unknown };
  try {
    body = (await req.json()) as { message?: unknown; mode?: unknown; webSearch?: unknown };
  } catch {
    return NextResponse.json({ error: 'Некорректный JSON' }, { status: 400 });
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) return NextResponse.json({ error: 'Пустое сообщение' }, { status: 400 });
  if (message.length > 8000) return NextResponse.json({ error: 'Сообщение слишком длинное (максимум 8000 символов)' }, { status: 413 });

  const intelligence = createIntelligencePlan(body.mode, body.webSearch === true);
  const mode = intelligence.mode;
  const webEnabled = intelligence.webTools;

  const state = loadBrain();
  state.history.push({ id: 'u-' + Date.now(), role: 'user', text: message, source: 'user', createdAt: new Date().toISOString() });

  // 1. Explicit active training command: "обучи мою ии: <тема>"
  const trainMatch = message.match(/^(?:обучи мою ии|обучи локальную ии|обучи ollama|научи мою ии)\s*:?\s*(.+)$/i);
  if (trainMatch) {
    const res = await runCurriculumTraining(trainMatch[1].trim(), state);
    const entry: ChatEntry = {
      id: 'a-' + (Date.now() + 1),
      role: 'assistant',
      text: res.text,
      source: res.source,
      learnedBy: 'кандидаты собраны, ожидают проверки',
      createdAt: new Date().toISOString(),
    };
    state.history.push(entry);
    saveBrain(state);
    return NextResponse.json({
      ok: true,
      reply: entry,
      stats: {
        memories: state.memories.length,
        tasksActive: state.tasks.filter((t) => !t.done).length,
        knowledge: state.knowledge.length,
        verifiedPairs: countHumanVerifiedPairs(),
        trainingPairs: state.trainingPairs,
      },
      history: state.history,
    });
  }

  // 2. Apply silent state updates (memory / tasks / learned rules) WITHOUT bypassing the real AI!
  let liveContext = '';
  const memMatch = message.match(/^(?:запомни|запиши в память)\s*:?\s*(.+)$/i);
  if (memMatch) {
    state.memories.push({ id: 'mem-' + Date.now(), text: memMatch[1].trim(), createdAt: new Date().toISOString() });
    liveContext += `Выполнено: запись «${memMatch[1].trim()}» сохранена в долгую память.\n`;
  }
  const addTaskMatch = message.match(/^(?:добавь задачу|новая задача)\s*:?\s*(.+)$/i);
  if (addTaskMatch) {
    const item: TaskItem = { id: state.nextTaskId++, title: addTaskMatch[1].trim(), done: false, createdAt: new Date().toISOString() };
    state.tasks.push(item);
    liveContext += `Выполнено: создана задача #${item.id} «${item.title}».\n`;
  }
  const doneMatch = message.match(/^(?:выполнил|готово)\s*#?(\d+)$/i);
  if (doneMatch) {
    const t = state.tasks.find((x) => x.id === Number(doneMatch[1]));
    if (t) {
      t.done = true;
      liveContext += `Выполнено: задача #${t.id} «${t.title}» отмечена готовой.\n`;
    }
  }

  // 3. Live weather context (passed naturally to the AI!)
  const weatherMatch = message.match(/(?:погода|weather)(?:\s+(?:в\s+)?([A-Za-zА-Яа-яЁё\- ]{2,30}))?/i);
  if (webEnabled && weatherMatch) {
    const city = (weatherMatch[1] || 'Москва').trim();
    const w = await fetchWeather(city);
    if (w) liveContext += `Живая погода (${city}): ${w}\n`;
  }

  // 4. Web search context (Google News RSS + SearXNG + DuckDuckGo)
  let webSources: WebSource[] = [];
  if (shouldSearchWeb(message, webEnabled)) {
    webSources = await searchWeb(message);
  }

  // 5. Ask the REAL AI brain (all queries get natural, intelligent replies!)
  const recent = state.history
    .filter((h) => h.role === 'user' || h.role === 'assistant')
    .slice(-12)
    .map((h) => ({ role: h.role, content: h.text }));
  const messages = [{ role: 'system', content: buildSystemPrompt(state, liveContext, webSources) }, ...recent];

  let reply: { text: string; source: string } | null = null;
  let lastApiError: string | null = null;

  if (intelligence.primary === 'ollama') {
    reply = await callOllama(messages);
  }
  if (!reply && (intelligence.primary === 'cloud' || mayUseCloudFallback(intelligence, true))) {
    const apiRes = await callCloudApi(messages);
    if (apiRes && 'error' in apiRes) lastApiError = apiRes.error;
    else if (apiRes) reply = apiRes;
  }

  if (!reply) {
    reply = {
      text: lastApiError
        ? `Не удалось связаться с ИИ (${lastApiError}).\n\nЛокальные данные:\n${getSystemSnapshot(state)}${liveContext ? '\n' + liveContext : ''}`
         : `Локальная модель Ollama сейчас недоступна. Запусти Ollama и загрузи модель, затем повтори запрос.\n\nЛокальные данные:\n${getSystemSnapshot(state)}${liveContext ? '\n' + liveContext : ''}`,
      source: 'local-fallback',
    };
  }

  // Optional network-assisted research is available only in explicitly selected cloud modes.
  // Retrieved material remains unverified candidate data until a human reviews it.
  let autoLearned = false;
  if (webEnabled && (mode === 'coop' || mode === 'api') && (reply.source === 'local-fallback' || isUncertainReply(reply.text))) {
    const ruSources = await learnFromRuSources(message);
    if (ruSources.length > 0) {
      autoLearned = true;
      webSources = [...webSources, ...ruSources].slice(0, 5);
      queueTopicForAutoLearning(message);
      for (const src of ruSources) {
        const fact = `${src.title}: ${src.snippet}`.slice(0, 200);
        appendJsonl(CANDIDATE_DATASET_FILE, {
          messages: [
            { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
            { role: 'user', content: message },
            { role: 'assistant', content: `${src.title}: ${src.snippet}` },
          ],
          teacher: 'ru-auto-learn',
          score: 0,
          status: 'candidate',
          url: src.url,
          ts: new Date().toISOString(),
        });
        state.trainingPairs += 1;
      }

      if (mode === 'coop' || mode === 'api' || mode === 'ollama') {
        const retryMsgs = [{ role: 'system', content: buildSystemPrompt(state, liveContext, webSources) }, ...recent];
        let retryRes: { text: string; source: string } | { error: string } | null = null;
        if (intelligence.primary === 'ollama') retryRes = await callOllama(retryMsgs);
        if (!retryRes && (intelligence.primary === 'cloud' || mayUseCloudFallback(intelligence, true))) {
          retryRes = await callCloudApi(retryMsgs);
        }
        if (retryRes && !('error' in retryRes)) {
          reply = retryRes;
        } else {
          reply = {
              text: 'Я не знала ответ, поэтому сама изучила эту тему по российским источникам (Хабр / Википедия):\n\n' +
                ruSources.map((r, i) => `${i + 1}. ${r.title}\n${r.snippet}`).join('\n'),
              source: 'ru-auto-learn',
          };
        }
      }
    }
  }

  const willLearn = reply.source.startsWith('ollama:') || reply.source.startsWith('api:');
  const entryId = 'a-' + (Date.now() + 1);
  const entry: ChatEntry = {
    id: entryId,
    role: 'assistant',
    text: reply.text,
    source: reply.source,
    sources: webSources.length > 0 ? webSources : undefined,
    learnedBy: autoLearned ? '📚 изучила сама (Хабр/Вики RU)' : willLearn ? 'проверяется…' : undefined,
    createdAt: new Date().toISOString(),
  };

  state.history.push(entry);
  saveBrain(state);

  if (willLearn && mode === 'coop') {
    void judgeAndLearnInBackground(entryId, message, reply.text, reply.source);
  }

  return NextResponse.json({
    ok: true,
    reply: entry,
    stats: {
      memories: state.memories.length,
      tasksActive: state.tasks.filter((t) => !t.done).length,
      knowledge: state.knowledge.length,
      verifiedPairs: countHumanVerifiedPairs(),
      trainingPairs: state.trainingPairs,
    },
    history: state.history,
  });
}

export async function DELETE() {
  const state = loadBrain();
  state.history = [
    {
      id: 'welcome-' + Date.now(),
      role: 'assistant',
      text: 'История чата очищена. Память, задачи и накопленный опыт сохранены.',
      source: 'system',
      createdAt: new Date().toISOString(),
    },
  ];
  saveBrain(state);
  return NextResponse.json({
    ok: true,
    history: state.history,
    stats: {
      memories: state.memories.length,
      tasksActive: state.tasks.filter((t) => !t.done).length,
      knowledge: state.knowledge.length,
      verifiedPairs: countHumanVerifiedPairs(),
      trainingPairs: state.trainingPairs,
    },
  });
}
