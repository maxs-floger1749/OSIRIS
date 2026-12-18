import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, '.osiris_data');
const BRAIN_FILE = path.join(DATA_DIR, 'brain.json');
const CURRICULUM_FILE = path.join(DATA_DIR, 'curriculum.json');
const PROVIDERS_FILE = path.join(DATA_DIR, 'providers.json');
const VERIFIED_FILE = path.join(DATA_DIR, 'training_pairs_verified.jsonl');
const ALL_FILE = path.join(DATA_DIR, 'training_pairs.jsonl');
const LOG_FILE = path.join(DATA_DIR, 'master-trainer.log');

const DEFAULT_TOPICS = [
  'TypeScript и Node.js',
  'JavaScript и веб-платформы',
  'React и Next.js',
  'Python и автоматизация',
  'Алгоритмы и структуры данных',
  'Математика и математическая логика',
  'Статистика и теория вероятностей',
  'Физика и естественные науки',
  'Химия и материаловедение',
  'Биология и биотехнологии',
  'Астрономия и космос',
  'Информатика и архитектура компьютеров',
  'Linux и операционные системы',
  'Bash и системное администрирование',
  'Сети и интернет-протоколы',
  'Docker и контейнеризация',
  'DevOps и CI/CD',
  'Облачная инфраструктура',
  'SQL и проектирование баз данных',
  'Информационная безопасность',
  'Криптография и приватность',
  'Машинное обучение и глубокое обучение',
  'Большие языковые модели и NLP',
  'ИИ-агенты и RAG',
  'Робототехника и автономные системы',
  'Электроника и микроконтроллеры',
  'Инженерия и теория управления',
  'Экономика и системное мышление',
  'История и цивилизации',
  'География и геоинформатика',
  'Языки и лингвистика',
  'Критическое мышление и логика аргументации',
  'Научный метод и проверка источников',
  'Письмо и коммуникация',
  'UX и проектирование интерфейсов',
  'Управление проектами и продуктивность',
];

const INTERVAL_MIN = Math.max(5, Number(process.env.MASTER_TRAIN_INTERVAL_MIN || '5') || 5);

function loadEnv(filename) {
  const p = path.join(ROOT, filename);
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnv('.env.local');
loadEnv('.env');

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
  } catch { /* ignore */ }
}

function loadJson(p, fb) {
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch { /* ignore */ }
  return fb;
}

function saveJson(p, d) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(d, null, 2), 'utf8');
}

function cleanText(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nextTopic() {
  const cur = loadJson(CURRICULUM_FILE, { index: 0, topics: DEFAULT_TOPICS, completed: [] });
  const topics = Array.isArray(cur.topics) && cur.topics.length ? cur.topics : DEFAULT_TOPICS;
  const idx = typeof cur.index === 'number' ? cur.index : 0;
  const topic = topics[idx % topics.length];
  cur.index = (idx + 1) % topics.length;
  cur.topics = topics;
  cur.completed = Array.isArray(cur.completed) ? cur.completed : [];
  cur.completed.push({ topic, at: new Date().toISOString(), mode: 'master' });
  if (cur.completed.length > 250) cur.completed = cur.completed.slice(-250);
  saveJson(CURRICULUM_FILE, cur);
  return topic;
}

// 1. Live keyless web research (Habr RU + Wikipedia RU + Google News RU)
async function researchTopic(topic) {
  const findings = [];

  // Habr RSS (RU)
  try {
    const r = await fetch(
      `https://habr.com/ru/rss/search/?q=${encodeURIComponent(topic)}&order_by=relevance&target_type=posts&fl=ru`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (r.ok) {
      const xml = await r.text();
      const rx = /<item>([\s\S]*?)<\/item>/g;
      let m;
      while ((m = rx.exec(xml)) !== null && findings.length < 3) {
        const b = m[1];
        const t = b.match(/<title>([\s\S]*?)<\/title>/);
        const d = b.match(/<description>([\s\S]*?)<\/description>/);
        const l = b.match(/<link>([\s\S]*?)<\/link>/);
        if (t) {
          findings.push({
            source: 'habr-ru',
            title: cleanText(t[1]),
            text: d ? cleanText(d[1]).slice(0, 320) : '',
            url: l ? cleanText(l[1]) : '',
          });
        }
      }
    }
  } catch { /* ignore */ }

  // Wikipedia RU
  try {
    const sr = await fetch(
      `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&format=json&srlimit=2`,
      { headers: { 'User-Agent': 'OSIRIS-MasterTrainer/1.0' } }
    );
    if (sr.ok) {
      const sd = await sr.json();
      for (const h of sd?.query?.search || []) {
        if (!h?.title) continue;
        const gr = await fetch(
          `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title)}`,
          { headers: { 'User-Agent': 'OSIRIS-MasterTrainer/1.0' } }
        );
        if (!gr.ok) continue;
        const g = await gr.json();
        if (g?.extract) {
          findings.push({
            source: 'wikipedia-ru',
            title: h.title,
            text: g.extract.slice(0, 360),
            url: g?.content_urls?.desktop?.page || '',
          });
        }
      }
    }
  } catch { /* ignore */ }

  // Google News RU RSS
  try {
    const nr = await fetch(
      `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=ru&gl=RU&ceid=RU:ru`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (nr.ok) {
      const xml = await nr.text();
      const rx = /<item>([\s\S]*?)<\/item>/g;
      let m;
      let n = 0;
      while ((m = rx.exec(xml)) !== null && n < 2) {
        const b = m[1];
        const t = b.match(/<title>([\s\S]*?)<\/title>/);
        const l = b.match(/<link>([\s\S]*?)<\/link>/);
        if (t) {
          findings.push({
            source: 'google-news-ru',
            title: cleanText(t[1]),
            text: '',
            url: l ? cleanText(l[1]) : '',
          });
          n += 1;
        }
      }
    }
  } catch { /* ignore */ }

  return findings;
}

// 2. Collect ALL available AI teachers (Hub providers + .env + GigaChat + YandexGPT + Ollama)
async function callOpenAiTeacher(name, apiBase, model, apiKey, messages) {
  try {
    const r = await fetch(`${apiBase.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0.5 }),
    });
    if (!r.ok) {
      log(`${name}: HTTP ${r.status}`);
      return null;
    }
    const d = await r.json();
    const text = d?.choices?.[0]?.message?.content?.trim();
    return text ? { source: `${name}:${model}`, text } : null;
  } catch (e) {
    log(`${name}: ошибка (${e.message})`);
    return null;
  }
}

async function callGeminiTeacher(messages) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: messages.filter((m) => m.role !== 'system')
          .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        systemInstruction: { parts: [{ text: messages.find((m) => m.role === 'system')?.content || '' }] },
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: { type: 'OBJECT', properties: {
              q: { type: 'STRING' }, a: { type: 'STRING' }, fact: { type: 'STRING' }
            }, required: ['q', 'a', 'fact'] }
          }
        }
      })
    });
    if (!r.ok) {
      log(`Gemini: HTTP ${r.status}`);
      return null;
    }
    const d = await r.json();
    const text = d?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
    return text ? { source: `gemini:${model}`, text } : null;
  } catch (e) {
    log(`Gemini: ошибка (${e.message})`);
    return null;
  }
}

async function callYandexGptTeacher(messages) {
  const key = (process.env.YANDEX_API_KEY || '').trim();
  const folder = (process.env.YANDEX_FOLDER_ID || '').trim();
  if (!key || !folder) return null;
  try {
    const r = await fetch('https://llm.api.cloud.yandex.net/foundationModels/v1/completion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Api-Key ${key}` },
      body: JSON.stringify({
        modelUri: `gpt://${folder}/yandexgpt/latest`,
        completionOptions: { stream: false, temperature: 0.5, maxTokens: 1200 },
        messages: messages.map((m) => ({ role: m.role, text: m.content })),
      }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    const text = d?.result?.alternatives?.[0]?.message?.text?.trim();
    return text ? { source: 'yandexgpt:latest', text } : null;
  } catch {
    return null;
  }
}

async function callOllamaTeacher(messages) {
  const base = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const model = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
  try {
    const r = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, stream: false, messages }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    const text = d?.message?.content?.trim();
    return text ? { source: `ollama:${model}`, text } : null;
  } catch {
    return null;
  }
}

async function askAllTeachers(topic, webFindings) {
  const context = webFindings
    .map((f, i) => `[${i + 1}] (${f.source}) ${f.title}: ${f.text}`)
    .join('\n');

  const messages = [
    {
      role: 'system',
      content:
        'Ты учитель локальной нейросети OSIRIS. На основе темы и свежих данных из интернета создай СТРОГО валидный JSON-массив из 6 точных практических пар на русском. Без markdown: [{"q":"вопрос","a":"чёткий полезный ответ","fact":"короткий вывод до 150 символов"}]',
    },
    {
      role: 'user',
      content: `Тема: ${topic}\n\nСвежие найденные материалы:\n${context || 'нет (используй свои знания)'}`,
    },
  ];

  const outputs = [];

  // Primary teacher: Google Gemini Developer API (key supplied via GitHub Secret).
  const gemini = await callGeminiTeacher(messages);
  if (gemini) outputs.push(gemini);

  // Providers added via /providers UI
  const hub = process.env.OSIRIS_DISABLE_PROVIDER_FILE === '1' ? [] : loadJson(PROVIDERS_FILE, []);
  if (Array.isArray(hub)) {
    for (const p of hub) {
      if (p?.enabled && p?.apiKey && p?.apiBase) {
        const res = await callOpenAiTeacher(p.name || 'hub', p.apiBase, p.model || 'gpt-4o-mini', p.apiKey, messages);
        if (res) outputs.push(res);
      }
    }
  }

  // .env.local OpenAI-compatible teacher (e.g. triklz27.ru / claude-fable-5)
  if ((process.env.JARVIS_API_KEY || '').trim()) {
    const res = await callOpenAiTeacher(
      'env-ai',
      process.env.JARVIS_API_BASE || 'https://triklz27.ru/v1',
      process.env.JARVIS_MODEL || 'claude-fable-5',
      process.env.JARVIS_API_KEY.trim(),
      messages
    );
    if (res) outputs.push(res);
  }

  // Optional YandexGPT (Russian cloud AI)
  const yx = await callYandexGptTeacher(messages);
  if (yx) outputs.push(yx);

  // Optional Local Ollama (zero API keys)
  const ol = await callOllamaTeacher(messages);
  if (ol) outputs.push(ol);

  return outputs;
}

async function runCycle(customTopic) {
  const topic = customTopic || nextTopic();
  log(`=== Цикл обучения: «${topic}» ===`);

  const web = await researchTopic(topic);
  log(`Интернет-поиск (Хабр / Вики RU / Новости): найдено материалов ${web.length}`);

  const teacherOutputs = await askAllTeachers(topic, web);
  log(`ИИ-учителей ответило: ${teacherOutputs.length}`);

  const brain = loadJson(BRAIN_FILE, {
    memories: [],
    tasks: [],
    learned: [],
    knowledge: [],
    trainingPairs: 0,
    verifiedPairs: 0,
    history: [],
    nextTaskId: 1,
  });

  const existing = new Set((brain.knowledge || []).map((k) => k.fact));
  let added = 0;

  // Save synthesized Q/A pairs from AI teachers
  for (const out of teacherOutputs) {
    const m = out.text.match(/\[[\s\S]*\]/);
    if (!m) continue;
    let items = [];
    try { items = JSON.parse(m[0]); } catch { continue; }
    for (const it of items) {
      if (!it?.q || !it?.a) continue;
      const fact = String(it.fact || it.a).trim().slice(0, 180);
      if (existing.has(fact)) continue;
      existing.add(fact);
      const rec = {
        messages: [
          { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
          { role: 'user', content: String(it.q).trim() },
          { role: 'assistant', content: String(it.a).trim() },
        ],
        topic,
        teacher: out.source,
        status: 'candidate',
        score: 0,
        ts: new Date().toISOString(),
      };
      fs.appendFileSync(ALL_FILE, JSON.stringify(rec) + '\n', 'utf8');
      brain.trainingPairs = (brain.trainingPairs || 0) + 1;
      brain.knowledge.push({
        id: `mt-${Date.now()}-${added}`,
        fact,
        status: 'candidate',
        score: 0,
        teacher: out.source,
        student: 'osiris-jarvis',
        createdAt: new Date().toISOString(),
      });
      added += 1;
    }
  }

  // Fallback: even if ZERO AI teachers are available, still learn directly from web findings!
  if (added === 0 && web.length > 0) {
    for (const f of web) {
      const fact = `${f.title}${f.text ? ': ' + f.text : ''}`.slice(0, 180);
      if (existing.has(fact)) continue;
      existing.add(fact);
      const rec = {
        messages: [
          { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
          { role: 'user', content: `Расскажи по теме «${topic}»: ${f.title}` },
          { role: 'assistant', content: `${f.text || f.title}${f.url ? '\n' + f.url : ''}` },
        ],
        topic,
        teacher: f.source,
        status: 'candidate',
        score: 0,
        url: f.url,
        ts: new Date().toISOString(),
      };
      fs.appendFileSync(ALL_FILE, JSON.stringify(rec) + '\n', 'utf8');
      brain.trainingPairs = (brain.trainingPairs || 0) + 1;
      brain.knowledge.push({
        id: `mtw-${Date.now()}-${added}`,
        fact,
        status: 'candidate',
        score: 0,
        teacher: f.source,
        student: 'osiris-jarvis',
        createdAt: new Date().toISOString(),
      });
      added += 1;
    }
  }

  if (brain.knowledge.length > 350) brain.knowledge = brain.knowledge.slice(-350);
  saveJson(BRAIN_FILE, brain);
  log(`Итог цикла: +${added} новых кандидатов для проверки; подтверждение фактов и обучение весов не выполнялись.`);

  // Rebuild local Ollama model automatically if present
  const trainScript = path.join(ROOT, 'tools/train-ollama-from-dataset.sh');
  if (added > 0 && fs.existsSync(trainScript)) {
    try {
      execSync('command -v ollama >/dev/null 2>&1', { stdio: 'ignore' });
      execSync(`bash "${trainScript}"`, { stdio: 'inherit' });
    } catch { /* Ollama not installed locally */ }
  }
}

const args = process.argv.slice(2);
const once = args.includes('--once');
const tIdx = args.indexOf('--topic');
const customTopic = tIdx !== -1 ? args[tIdx + 1] : undefined;

if (once) {
  await runCycle(customTopic);
} else {
  log(`Master-Trainer запущен (Интернет + Все ИИ). Интервал: ${INTERVAL_MIN} мин.`);
  await runCycle(customTopic);
  setInterval(() => void runCycle(), INTERVAL_MIN * 60_000);
}
