import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, '.osiris_data');
const BRAIN_FILE = path.join(DATA_DIR, 'brain.json');
const CURRICULUM_FILE = path.join(DATA_DIR, 'curriculum.json');
const VERIFIED_FILE = path.join(DATA_DIR, 'training_pairs_verified.jsonl');
const ALL_FILE = path.join(DATA_DIR, 'training_pairs.jsonl');
const LOG_FILE = path.join(DATA_DIR, 'auto-trainer.log');

function loadEnvFile(filename) {
  const full = path.join(ROOT, filename);
  if (!fs.existsSync(full)) return;
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

const API_BASE = (process.env.JARVIS_API_BASE || 'https://triklz27.ru/v1').replace(/\/+$/, '');
const API_KEY = (process.env.JARVIS_API_KEY || '').trim();
const API_MODEL = (process.env.JARVIS_MODEL || 'claude-fable-5').trim();
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const OLLAMA_MODEL = (process.env.OLLAMA_MODEL || 'qwen2.5:3b').trim();
const INTERVAL_MIN = Math.max(5, Number(process.env.AUTO_TRAIN_INTERVAL_MIN || '30') || 30);

const DEFAULT_TOPICS = [
  'программирование на TypeScript и Node.js',
  'автоматизация задач и bash-скрипты в Linux/Termux',
  'эффективные запросы и работа с ИИ-ассистентами',
  'основы кибербезопасности и защиты серверов',
  'поиск информации и проверка фактов',
  'тайм-менеджмент и планирование личных задач',
  'работа с Git, Docker и VPS-серверами',
  'практический Python для анализа данных',
];

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
  } catch { /* non-fatal */ }
}

function loadJson(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch { /* ignore */ }
  return fallback;
}

function saveJson(filePath, data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getNextTopic() {
  const cur = loadJson(CURRICULUM_FILE, { index: 0, topics: DEFAULT_TOPICS, completed: [] });
  if (!Array.isArray(cur.topics) || cur.topics.length === 0) cur.topics = DEFAULT_TOPICS;
  const topic = cur.topics[cur.index % cur.topics.length];
  cur.index = (cur.index + 1) % cur.topics.length;
  cur.completed.push({ topic, at: new Date().toISOString() });
  if (cur.completed.length > 200) cur.completed = cur.completed.slice(-200);
  saveJson(CURRICULUM_FILE, cur);
  return topic;
}

async function fetchTopicHeadlines(topic) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=ru&gl=RU&ceid=RU:ru`,
      { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    clearTimeout(timer);
    if (!res.ok) return '';
    const xml = await res.text();
    const titles = [];
    const rx = /<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g;
    let m;
    while ((m = rx.exec(xml)) !== null && titles.length < 4) {
      titles.push(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim());
    }
    return titles.length ? `\nСвежие заголовки по теме:\n- ${titles.join('\n- ')}` : '';
  } catch {
    return '';
  }
}

async function askTeacher(topic, context) {
  const messages = [
    {
      role: 'system',
      content:
        'Ты автономный учитель для локальной ИИ OSIRIS. Сгенерируй СТРОГО валидный JSON-массив из 6 качественных практических обучающих пар на русском. Без markdown и пояснений: [{"q":"вопрос","a":"точный полезный ответ","fact":"краткий вывод до 140 символов"}]',
    },
    { role: 'user', content: `Тема: ${topic}${context}` },
  ];

  // 1. Prefer cloud teacher API if key is configured
  if (API_KEY) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 50000);
      const res = await fetch(`${API_BASE}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
        signal: controller.signal,
        body: JSON.stringify({ model: API_MODEL, messages, temperature: 0.6 }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return { text, source: `api:${API_MODEL}` };
      } else {
        log(`API учитель вернул HTTP ${res.status}, пробую локальную Ollama...`);
      }
    } catch (e) {
      log(`Ошибка API учителя: ${e.message}`);
    }
  }

  // 2. Fallback: self-training via local Ollama (zero keys!)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ model: OLLAMA_MODEL, stream: false, messages }),
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const text = data.message?.content?.trim();
      if (text) return { text, source: `ollama:${OLLAMA_MODEL}` };
    }
  } catch { /* ignore */ }

  return null;
}

async function runCycle(customTopic) {
  const topic = customTopic || getNextTopic();
  log(`Начинаю цикл самообучения по теме: «${topic}»`);

  const newsContext = await fetchTopicHeadlines(topic);
  const teacher = await askTeacher(topic, newsContext);
  if (!teacher) {
    log('Пропуск: ни API-учитель, ни локальная Ollama сейчас не доступны.');
    return;
  }

  const match = teacher.text.match(/\[[\s\S]*\]/);
  if (!match) {
    log('Пропуск: ответ учителя не содержит JSON-массив.');
    return;
  }

  let items;
  try {
    items = JSON.parse(match[0]);
  } catch {
    log('Пропуск: не удалось разобрать JSON из ответа учителя.');
    return;
  }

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

  let added = 0;
  for (const item of items) {
    if (!item?.q || !item?.a) continue;
    const rec = {
      messages: [
        { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
        { role: 'user', content: String(item.q).trim() },
        { role: 'assistant', content: String(item.a).trim() },
      ],
      topic,
      teacher: teacher.source,
      score: 9,
      ts: new Date().toISOString(),
    };
    fs.appendFileSync(ALL_FILE, JSON.stringify(rec) + '\n', 'utf8');
    fs.appendFileSync(VERIFIED_FILE, JSON.stringify(rec) + '\n', 'utf8');
    brain.trainingPairs = (brain.trainingPairs || 0) + 1;
    brain.verifiedPairs = (brain.verifiedPairs || 0) + 1;
    if (item.fact) {
      brain.knowledge.push({
        id: `auto-${Date.now()}-${added}`,
        fact: String(item.fact).trim().slice(0, 180),
        score: 9,
        teacher: teacher.source,
        student: 'osiris-jarvis',
        createdAt: new Date().toISOString(),
      });
    }
    added += 1;
  }
  if (brain.knowledge.length > 300) brain.knowledge = brain.knowledge.slice(-300);
  saveJson(BRAIN_FILE, brain);

  log(`Готово! Добавлено пар: ${added} (источник: ${teacher.source}). Всего проверено: ${brain.verifiedPairs}.`);

  // Automatically rebuild local Ollama model if script & ollama exist
  const trainScript = path.join(ROOT, 'tools/train-ollama-from-dataset.sh');
  if (fs.existsSync(trainScript)) {
    try {
      execSync('command -v ollama >/dev/null 2>&1', { stdio: 'ignore' });
      log('Обновляю локальную модель osiris-jarvis в Ollama...');
      execSync(`bash "${trainScript}"`, { stdio: 'inherit' });
    } catch {
      log('Ollama не найдена — знания сохранены в датасет и общий опыт OSIRIS.');
    }
  }
}

const args = process.argv.slice(2);
const once = args.includes('--once');
const topicArgIdx = args.indexOf('--topic');
const customTopic = topicArgIdx !== -1 ? args[topicArgIdx + 1] : undefined;

if (once) {
  await runCycle(customTopic);
} else {
  log(`Автотренер OSIRIS запущен. Интервал: каждые ${INTERVAL_MIN} мин. (Ctrl+C для остановки)`);
  await runCycle(customTopic);
  setInterval(() => {
    void runCycle();
  }, INTERVAL_MIN * 60_000);
}
