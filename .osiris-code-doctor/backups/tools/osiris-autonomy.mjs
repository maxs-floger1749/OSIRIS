import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DATA = path.join(ROOT, '.osiris_data');
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const LAB = path.join(DATA, 'lab', STAMP);
const REPORT = path.join(DATA, 'osiris-autonomy-report.json');

fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(LAB, { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  mode: 'autonomous-safe',
  stages: [],
  changesAppliedToProduction: false
};

function log(message) {
  console.log(`[OSIRIS] ${message}`);
}

function stage(name, status, details = {}) {
  report.stages.push({ name, status, ...details });
  log(`${name}: ${status}`);
}

function run(command, args, timeout = 180000) {
  return new Promise(resolve => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: process.env,
      stdio: 'inherit'
    });

    let finished = false;
    const timer = setTimeout(() => {
      if (!finished) {
        child.kill('SIGTERM');
        resolve({ ok: false, reason: 'timeout' });
        finished = true;
      }
    }, timeout);

    child.on('error', error => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ ok: false, reason: error.message });
    });

    child.on('exit', code => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ ok: code === 0, code });
    });
  });
}

function copyIfExists(relative) {
  const source = path.join(ROOT, relative);
  if (!fs.existsSync(source)) return false;

  const destination = path.join(LAB, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  return true;
}

async function main() {
  log('Запуск автономного цикла.');

  // 1. Исследование: не запускаем второго тренера,
  // если постоянный Core уже работает.
  let coreRunning = false;
  try {
    const lock = JSON.parse(
      fs.readFileSync(path.join(DATA, 'osiris-core.lock'), 'utf8')
    );
    process.kill(lock.pid, 0);
    coreRunning = true;
  } catch {}

  if (coreRunning) {
    stage('Исследование', 'delegated-to-running-core');
  } else {
    const research = await run(
      process.execPath,
      ['tools/master-trainer.mjs', '--once'],
      420000
    );
    stage('Исследование', research.ok ? 'completed' : 'failed', research);
  }

  // 2. Проверка структуры и качества знаний.
  const audit = await run(process.execPath, [
    'tools/osiris-data-audit.mjs'
  ]);
  stage('Аудит знаний', audit.ok ? 'completed' : 'failed', audit);

  const gate = await run(process.execPath, [
    'tools/osiris-knowledge-gate.mjs'
  ]);
  stage('Проверка знаний', gate.ok ? 'completed' : 'failed', gate);

  // 3. Планирование улучшений.
  const planner = await run(process.execPath, [
    'tools/osiris-improvement-planner.mjs'
  ]);
  stage('Планирование', planner.ok ? 'completed' : 'failed', planner);

  // 4. Лаборатория: отдельные копии файлов,
  // никаких изменений рабочего исходного кода.
  const files = [
    'tools/osiris-core.mjs',
    'tools/osiris-self-audit.mjs',
    'tools/osiris-data-audit.mjs',
    'tools/osiris-knowledge-gate.mjs',
    'tools/osiris-improvement-planner.mjs',
    'tools/master-trainer.mjs',
    'package.json'
  ];

  const copied = files.filter(copyIfExists);

  fs.writeFileSync(
    path.join(LAB, 'LAB-README.json'),
    JSON.stringify({
      createdAt: new Date().toISOString(),
      copiedFiles: copied,
      purpose: 'Изолированный снимок для анализа и подготовки изменений',
      productionFilesModified: false,
      patchApplicationAllowed: false
    }, null, 2)
  );

  stage('Лаборатория', 'snapshot-created', {
    files: copied,
    directory: LAB
  });

  // 5. Проверка проекта. Полный набор тестов запускается
  // только если явно задан RUN_FULL_TESTS=1.
  const syntaxFiles = copied.filter(file => file.endsWith('.mjs'));
  let syntaxOk = true;

  for (const file of syntaxFiles) {
    const result = await run(process.execPath, ['--check', file], 30000);
    if (!result.ok) syntaxOk = false;
  }

  stage('Синтаксическая проверка', syntaxOk ? 'passed' : 'failed');

  if (process.env.RUN_FULL_TESTS === '1') {
    const tests = await run('npm', ['test'], 300000);
    stage('Тесты проекта', tests.ok ? 'passed' : 'failed', tests);
  } else {
    stage('Полные тесты', 'not-run', {
      reason: 'Для экономии памяти Android; ранее полный набор тестов проходил.'
    });
  }

  report.finishedAt = new Date().toISOString();
  report.labDirectory = LAB;
  report.nextStep =
    'Изучить предложения, подготовить патч в лаборатории, проверить тестами и запросить подтверждение перед внедрением.';

  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));

  log('Автономный цикл завершён.');
  log(`Отчёт: ${REPORT}`);
  log(`Лаборатория: ${LAB}`);
}

main().catch(error => {
  report.fatalError = String(error);
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
