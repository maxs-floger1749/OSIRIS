import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const TASK = (process.env.TASK || '').trim();
const SUMMARY_FILE = process.env.GITHUB_STEP_SUMMARY;

const API_BASE = (
  process.env.JARVIS_API_BASE ||
  (process.env.OPENAI_API_KEY ? 'https://api.openai.com/v1' : '')
).replace(/\/+$/, '');
const API_KEY = (process.env.JARVIS_API_KEY || process.env.OPENAI_API_KEY || '').trim();
const MODEL = (process.env.JARVIS_MODEL || 'gpt-4o-mini').trim();

const FORBIDDEN_PREFIXES = ['.env', '.git/', '.github/workflows/', '.osiris_data/', 'node_modules/'];

function writeSummary(md) {
  console.log(md);
  if (SUMMARY_FILE) {
    fs.appendFileSync(SUMMARY_FILE, `${md}\n`, 'utf8');
  }
}

function isSafePath(rel) {
  const norm = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm || norm.includes('..')) return false;
  return !FORBIDDEN_PREFIXES.some((p) => norm === p || norm.startsWith(p));
}

function listRepoFiles() {
  try {
    return execSync('git ls-files', { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter((f) => f && isSafePath(f))
      .slice(0, 120);
  } catch {
    return [];
  }
}

async function main() {
  if (!TASK) {
    writeSummary('### OSIRIS Coder\nЗадача (`TASK`) пустая — пропускаю этап генерации кода.');
    return;
  }

  if (!API_BASE || !API_KEY) {
    writeSummary(
      '### OSIRIS Coder\n⚠️ Не заданы GitHub Secrets (`JARVIS_API_BASE` + `JARVIS_API_KEY` + `JARVIS_MODEL` или `OPENAI_API_KEY`). Добавь их в **Settings → Secrets and variables → Actions**.'
    );
    return;
  }

  const files = listRepoFiles();
  const contextSnippets = [];
  for (const rel of files) {
    const low = rel.toLowerCase();
    const taskWords = TASK.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
    if (taskWords.some((w) => low.includes(w)) || rel === 'package.json') {
      const full = path.join(ROOT, rel);
      if (fs.existsSync(full) && fs.statSync(full).size < 20000) {
        contextSnippets.push(`--- ${rel} ---\n${fs.readFileSync(full, 'utf8')}`);
      }
      if (contextSnippets.length >= 6) break;
    }
  }

  const systemPrompt = [
    'Ты OSIRIS — аккуратный старший инженер в репозитории GitHub.',
    'Верни СТРОГО валидный JSON без markdown-обёртки в формате:',
    '{"summary":"краткое описание","edits":[{"path":"relative/path","content":"ПОЛНОЕ новое содержимое файла"}]}',
    'Меняй минимум файлов. НЕ трогай .env*, .github/workflows/*, .git/*, .osiris_data/*.',
    'Если задачу нельзя безопасно выполнить без уточнений, верни {"summary":"причина","edits":[]}.',
  ].join('\n');

  const userPrompt = [
    `Задача: ${TASK}`,
    '',
    'Список файлов репозитория (первые 120):',
    files.join('\n'),
    '',
    'Контекст выбранных файлов:',
    contextSnippets.join('\n\n') || '(не найдено прямых совпадений по имени файла)',
  ].join('\n');

  const res = await fetch(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Ошибка AI API HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const raw = (data?.choices?.[0]?.message?.content || '').trim();
  const jsonText = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const parsed = JSON.parse(jsonText);

  const edits = Array.isArray(parsed.edits) ? parsed.edits : [];
  const applied = [];

  for (const edit of edits) {
    const rel = String(edit?.path || '').trim();
    const content = typeof edit?.content === 'string' ? edit.content : null;
    if (!isSafePath(rel) || content === null) {
      writeSummary(`- Пропущен небезопасный или некорректный путь: \`${rel}\``);
      continue;
    }
    const full = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
    applied.push(rel);
  }

  writeSummary(
    [
      '### OSIRIS Background Coder Report',
      `**Задача:** ${TASK}`,
      `**Итог модели:** ${parsed.summary || 'Готово'}`,
      `**Изменённые файлы (${applied.length}):**`,
      ...(applied.length ? applied.map((f) => `- \`${f}\``) : ['- (нет изменений)']),
    ].join('\n')
  );
}

main().catch((err) => {
  console.error(err);
  writeSummary(`### OSIRIS Coder Error\n\`${err.message}\``);
  process.exit(1);
});
