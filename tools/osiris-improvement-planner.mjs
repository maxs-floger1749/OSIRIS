import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DATA = path.join(ROOT, '.osiris_data');

const readJson = file => {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));
  } catch {
    return null;
  }
};

const audit = readJson('osiris-deep-audit.json');
const dataAudit = readJson('osiris-data-audit.json');
const gate = readJson('knowledge-gate-report.json');
const brain = readJson('brain.json');

const tasks = [];

function add(priority, category, title, reason, action) {
  tasks.push({
    id: `improve-${tasks.length + 1}`,
    priority,
    category,
    title,
    reason,
    action,
    status: 'proposed',
    createdAt: new Date().toISOString(),
    requiresApproval: true
  });
}

// Качество знаний
if (!dataAudit) {
  add(
    'high',
    'knowledge',
    'Провести аудит обучающей базы',
    'Нет отчёта о качестве JSONL-датасета.',
    'Запустить tools/osiris-data-audit.mjs'
  );
} else {
  const malformed = dataAudit.files.reduce(
    (sum, file) => sum + file.parseErrors, 0
  );

  if (malformed > 0) {
    add(
      'high',
      'knowledge',
      'Исправить повреждённые записи',
      `Найдено повреждённых строк: ${malformed}.`,
      'Изолировать повреждённые строки и подготовить отчёт восстановления.'
    );
  }
}

if (!gate || gate.approved === undefined) {
  add(
    'high',
    'verification',
    'Усилить проверку достоверности знаний',
    'Нет результатов шлюза проверки.',
    'Проверять источники, независимость подтверждений и отдельные утверждения.'
  );
} else if (gate.approved === 0) {
  add(
    'high',
    'verification',
    'Создать конвейер независимой проверки',
    'Пока нет записей, прошедших формальные критерии шлюза.',
    'Добавить исследование утверждений по нескольким независимым источникам.'
  );
}

// Тестирование
const packageJson = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')
);

if (!packageJson.scripts?.test) {
  add(
    'high',
    'testing',
    'Настроить автоматические тесты',
    'В package.json отсутствует тестовый сценарий.',
    'Добавить тестовый запуск и проверки критических модулей.'
  );
}

// Архитектура
if (!fs.existsSync(path.join(ROOT, 'tools/osiris-core.mjs'))) {
  add(
    'high',
    'architecture',
    'Восстановить управляющее ядро',
    'Файл OSIRIS Core не найден.',
    'Проверить резервную копию и восстановить модуль после проверки.'
  );
}

if (!fs.existsSync(path.join(DATA, 'osiris-self-audit.json'))) {
  add(
    'medium',
    'architecture',
    'Запустить самоанализ ядра',
    'Нет отчёта самоанализа.',
    'Выполнить один цикл аудита.'
  );
}

// Состояние знаний
tasks.push({
  id: `improve-${tasks.length + 1}`,
  priority: 'medium',
  category: 'learning',
  title: 'Научиться выявлять устаревшие знания',
  reason: 'Знания могут со временем потерять актуальность.',
  action: 'Добавить дату актуальности, период повторной проверки и обнаружение устаревших фактов.',
  status: 'proposed',
  createdAt: new Date().toISOString(),
  requiresApproval: true
});

const rank = { high: 0, medium: 1, low: 2 };
tasks.sort((a, b) => rank[a.priority] - rank[b.priority]);

const result = {
  generatedAt: new Date().toISOString(),
  project: 'OSIRIS',
  mode: 'read-only planning',
  sourceAuditAvailable: Boolean(audit),
  knowledgeCount: brain?.knowledge?.length ?? null,
  proposals: tasks.length,
  tasks
};

const output = path.join(DATA, 'improvement-proposals.json');
fs.writeFileSync(output, JSON.stringify(result, null, 2));

console.log(JSON.stringify(result, null, 2));
console.log('\nПлан сохранён. Исходный код и база знаний не изменялись.');
