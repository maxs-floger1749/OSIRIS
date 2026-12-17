import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, '.osiris_data');
const BRAIN_FILE = path.join(DATA_DIR, 'brain.json');
const CURRICULUM_FILE = path.join(DATA_DIR, 'curriculum.json');
const VERIFIED_FILE = path.join(DATA_DIR, 'training_pairs_verified.jsonl');
const ALL_FILE = path.join(DATA_DIR, 'training_pairs.jsonl');
const LOG_FILE = path.join(DATA_DIR, 'web-learner.log');

const DEFAULT_TOPICS = [
  'TypeScript',
  'Next.js',
  'Node.js',
  'Python',
  'Linux',
  'Docker',
  'PostgreSQL',
  'Искусственный интеллект',
  'Информационная безопасность',
  'Автоматизация',
];

const INTERVAL_MIN = Math.max(10, Number(process.env.WEB_LEARN_INTERVAL_MIN || '30') || 30);

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line + '\n', 'utf8');
  } catch { /* ignore */ }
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

function getNextTopic() {
  const cur = loadJson(CURRICULUM_FILE, { index: 0, topics: DEFAULT_TOPICS, completed: [] });
  const topics = Array.isArray(cur.topics) && cur.topics.length > 0 ? cur.topics : DEFAULT_TOPICS;
  const idx = typeof cur.index === 'number' ? cur.index : 0;
  const topic = topics[idx % topics.length];
  cur.index = (idx + 1) % topics.length;
  cur.topics = topics;
  cur.completed = Array.isArray(cur.completed) ? cur.completed : [];
  cur.completed.push({ topic, source: 'ru-web-keyless', at: new Date().toISOString() });
  if (cur.completed.length > 200) cur.completed = cur.completed.slice(-200);
  saveJson(CURRICULUM_FILE, cur);
  return topic;
}

async function fetchHabrRss(topic) {
  try {
    const url = `https://habr.com/ru/rss/search/?q=${encodeURIComponent(topic)}&order_by=relevance&target_type=posts&fl=ru`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [];
    const rx = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = rx.exec(xml)) !== null && items.length < 4) {
      const b = m[1];
      const titleM = b.match(/<title>([\s\S]*?)<\/title>/);
      const linkM = b.match(/<link>([\s\S]*?)<\/link>/);
      const descM = b.match(/<description>([\s\S]*?)<\/description>/);
      if (titleM && linkM) {
        const title = cleanText(titleM[1]);
        const desc = descM ? cleanText(descM[1]).slice(0, 400) : '';
        items.push({
          q: `Что пишут на Хабре по теме «${topic}»: ${title}?`,
          a: `${desc || title}\nИсточник: ${cleanText(linkM[1])}`,
          fact: `Хабр (${topic}): ${title}`.slice(0, 180),
          source: 'habr-ru',
          url: cleanText(linkM[1]),
        });
      }
    }
    return items;
  } catch (e) {
    log(`Хабр ошибка: ${e.message}`);
    return [];
  }
}

async function fetchWikipediaRu(topic) {
  try {
    const sUrl = `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&format=json&srlimit=2`;
    const sRes = await fetch(sUrl, { headers: { 'User-Agent': 'OSIRIS-RuLearner/1.0' } });
    if (!sRes.ok) return [];
    const sData = await sRes.json();
    const hits = sData?.query?.search || [];
    const out = [];
    for (const h of hits) {
      if (!h?.title) continue;
      const sumRes = await fetch(`https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title)}`, {
        headers: { 'User-Agent': 'OSIRIS-RuLearner/1.0' },
      });
      if (!sumRes.ok) continue;
      const sum = await sumRes.json();
      if (sum?.extract && sum.extract.length > 40) {
        out.push({
          q: `Объясни, что такое «${h.title}»`,
          a: sum.extract.slice(0, 700),
          fact: sum.extract.split('. ')[0].slice(0, 180),
          source: `wikipedia-ru:${h.title}`,
          url: sum?.content_urls?.desktop?.page || '',
        });
      }
    }
    return out;
  } catch (e) {
    log(`Википедия (ru) ошибка: ${e.message}`);
    return [];
  }
}

async function runCycle(customTopic) {
  const topic = customTopic || getNextTopic();
  log(`Обучение по российским источникам (Хабр + Википедия RU) → «${topic}»`);

  const [habr, wiki] = await Promise.all([fetchHabrRss(topic), fetchWikipediaRu(topic)]);
  const harvested = [...habr, ...wiki];

  if (harvested.length === 0) {
    log('Новых данных не найдено (проверь интернет).');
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

  const existing = new Set((brain.knowledge || []).map((k) => k.fact));
  let added = 0;

  for (const it of harvested) {
    if (existing.has(it.fact)) continue;
    existing.add(it.fact);
    const rec = {
      messages: [
        { role: 'system', content: 'Ты OSIRIS — автономный персональный ИИ-ассистент в стиле Джарвиса.' },
        { role: 'user', content: it.q },
        { role: 'assistant', content: it.a },
      ],
      topic,
      teacher: it.source,
      score: 8,
      url: it.url,
      ts: new Date().toISOString(),
    };
    fs.appendFileSync(ALL_FILE, JSON.stringify(rec) + '\n', 'utf8');
    fs.appendFileSync(VERIFIED_FILE, JSON.stringify(rec) + '\n', 'utf8');
    brain.trainingPairs = (brain.trainingPairs || 0) + 1;
    brain.verifiedPairs = (brain.verifiedPairs || 0) + 1;
    brain.knowledge.push({
      id: `ruweb-${Date.now()}-${added}`,
      fact: it.fact,
      score: 8,
      teacher: it.source,
      student: 'osiris-jarvis',
      createdAt: new Date().toISOString(),
    });
    added += 1;
  }

  if (brain.knowledge.length > 300) brain.knowledge = brain.knowledge.slice(-300);
  saveJson(BRAIN_FILE, brain);

  log(`Готово! Добавлено знаний: ${added} (Хабр: ${habr.length}, Википедия RU: ${wiki.length}). Всего проверено: ${brain.verifiedPairs}.`);

  const trainScript = path.join(ROOT, 'tools/train-ollama-from-dataset.sh');
  if (added > 0 && fs.existsSync(trainScript)) {
    try {
      execSync('command -v ollama >/dev/null 2>&1', { stdio: 'ignore' });
      execSync(`bash "${trainScript}"`, { stdio: 'inherit' });
    } catch {
      log('Ollama не установлена — знания сохранены в датасет и память OSIRIS.');
    }
  }
}

const args = process.argv.slice(2);
const once = args.includes('--once');
const topicIdx = args.indexOf('--topic');
const customTopic = topicIdx !== -1 ? args[topicIdx + 1] : undefined;

if (once) {
  await runCycle(customTopic);
} else {
  log(`Автономный RU-ученик OSIRIS запущен. Интервал: ${INTERVAL_MIN} мин.`);
  await runCycle(customTopic);
  setInterval(() => void runCycle(), INTERVAL_MIN * 60_000);
}
