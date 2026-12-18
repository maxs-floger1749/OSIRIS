import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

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

const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const ALLOWED_USER = (process.env.TELEGRAM_ALLOWED_USER_ID || '').trim();
const OSIRIS_URL = (process.env.OSIRIS_LOCAL_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

if (!BOT_TOKEN) {
  console.error('Ошибка: добавь TELEGRAM_BOT_TOKEN=... в .env.local (токен от @BotFather).');
  process.exit(1);
}

const TG_API = `https://api.telegram.org/bot${BOT_TOKEN}`;
let offset = 0;

async function tgCall(method, body) {
  const res = await fetch(`${TG_API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function sendReply(chatId, text) {
  const safe = String(text || 'Пустой ответ').slice(0, 4000);
  await tgCall('sendMessage', { chat_id: chatId, text: safe });
}

async function askOsiris(message) {
  try {
    const res = await fetch(`${OSIRIS_URL}/api/jarvis/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, mode: process.env.JARVIS_BRAIN_MODE || 'coop', webSearch: true }),
    });
    if (!res.ok) return `Ошибка OSIRIS HTTP ${res.status}`;
    const data = await res.json();
    let reply = data?.reply?.text || 'Нет ответа от OSIRIS';
    if (Array.isArray(data?.reply?.sources) && data.reply.sources.length > 0) {
      reply += '\n\nИсточники:\n' + data.reply.sources.slice(0, 3).map((s, i) => `${i + 1}. ${s.title} — ${s.url}`).join('\n');
    }
    return reply;
  } catch (e) {
    return `Не удалось связаться с OSIRIS (${OSIRIS_URL}). Убедись, что bash tools/start-osiris.sh запущен.`;
  }
}

async function handleMessage(msg) {
  const chatId = msg?.chat?.id;
  const userId = String(msg?.from?.id || '');
  const text = (msg?.text || '').trim();
  if (!chatId || !text) return;

  if (ALLOWED_USER && userId !== ALLOWED_USER) {
    await sendReply(chatId, 'Доступ запрещён: твой Telegram ID не указан в TELEGRAM_ALLOWED_USER_ID.');
    return;
  }

  if (!ALLOWED_USER && text === '/start') {
    await sendReply(
      chatId,
      `Привет! OSIRIS Telegram-пульт подключён.\nТвой Telegram ID: ${userId}\nДля безопасности добавь в .env.local:\nTELEGRAM_ALLOWED_USER_ID=${userId}`
    );
    return;
  }

  await tgCall('sendChatAction', { chat_id: chatId, action: 'typing' });

  let prompt = text;
  if (text === '/start' || text === '/help') {
    await sendReply(
      chatId,
      [
        'OSIRIS Telegram-пульт готов:',
        '• Просто пиши любой вопрос или задачу',
        '• /status — состояние системы и памяти',
        '• /tasks — активные задачи',
        '• /memory — что OSIRIS помнит',
        '• /train <тема> — обучить датасет своей ИИ',
      ].join('\n')
    );
    return;
  }
  if (text === '/status') prompt = 'Статус системы';
  else if (text === '/tasks') prompt = 'Мои задачи';
  else if (text === '/memory') prompt = 'Что ты помнишь';
  else if (text.startsWith('/train ')) prompt = `обучи мою ии: ${text.slice(7).trim()}`;

  const answer = await askOsiris(prompt);
  await sendReply(chatId, answer);
}

console.log(`OSIRIS Telegram-бот запущен. Подключён к ${OSIRIS_URL}`);

async function poll() {
  while (true) {
    try {
      const data = await tgCall('getUpdates', { offset, timeout: 25 });
      if (data?.ok && Array.isArray(data.result)) {
        for (const upd of data.result) {
          offset = upd.update_id + 1;
          if (upd.message) await handleMessage(upd.message);
        }
      }
    } catch (e) {
      console.error('Ошибка polling:', e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

void poll();
