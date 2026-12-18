import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DATA = path.join(ROOT, '.osiris_data');
const STATE = path.join(DATA, 'osiris-core.json');
const LOCK = path.join(DATA, 'osiris-core.lock');
const LOG = path.join(DATA, 'osiris-core.log');

const INTERVAL = Math.max(
  15,
  Number(process.env.OSIRIS_CORE_INTERVAL_MIN || 30)
) * 60_000;

const TRAINER = path.join(ROOT, 'tools/master-trainer.mjs');
const once = process.argv.includes('--once');

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  fs.appendFileSync(LOG, line + '\n');
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8'));
  } catch {
    return {
      version: 1,
      status: 'initialized',
      cycle: 0,
      tasks: [
        { id: 1, title: 'Исследование и накопление знаний', status: 'pending' },
        { id: 2, title: 'Проверка качества накопленных знаний', status: 'pending' },
        { id: 3, title: 'Анализ архитектуры OSIRIS', status: 'pending' },
        { id: 4, title: 'Подготовка безопасных улучшений кода', status: 'pending' }
      ],
      history: []
    };
  }
}

function saveState(state) {
  const temp = STATE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(state, null, 2));
  fs.renameSync(temp, STATE);
}

function acquireLock() {
  if (fs.existsSync(LOCK)) {
    try {
      const old = JSON.parse(fs.readFileSync(LOCK, 'utf8'));
      try {
        process.kill(old.pid, 0);
        throw new Error(`OSIRIS Core уже запущен, PID ${old.pid}`);
      } catch (e) {
        if (e.message.includes('уже запущен')) throw e;
        fs.unlinkSync(LOCK);
      }
    } catch (e) {
      if (e.message.includes('уже запущен')) throw e;
      try { fs.unlinkSync(LOCK); } catch {}
    }
  }

  fs.writeFileSync(LOCK, JSON.stringify({
    pid: process.pid,
    startedAt: new Date().toISOString()
  }), { flag: 'wx' });
}

function releaseLock() {
  try {
    const lock = JSON.parse(fs.readFileSync(LOCK, 'utf8'));
    if (lock.pid === process.pid) fs.unlinkSync(LOCK);
  } catch {}
}

async function runResearch() {
  if (!fs.existsSync(TRAINER)) {
    throw new Error('master-trainer.mjs не найден');
  }

  log('Запускаю один исследовательский цикл.');

  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [TRAINER, '--once'], {
      cwd: ROOT,
      env: {
        ...process.env,
        MASTER_TRAIN_INTERVAL_MIN: '30'
      },
      stdio: 'inherit'
    });

    const timeout = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Исследовательский цикл превысил 7 минут'));
    }, 7 * 60_000);

    child.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });

    child.on('exit', code => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`Тренер завершился с кодом ${code}`));
    });
  });
}

function inspectProject(state) {
  const brainPath = path.join(DATA, 'brain.json');
  const brain = JSON.parse(fs.readFileSync(brainPath, 'utf8'));

  const report = {
    createdAt: new Date().toISOString(),
    knowledge: brain.knowledge?.length || 0,
    trainingPairs: brain.trainingPairs || 0,
    memories: brain.memories?.length || 0,
    tasks: brain.tasks?.length || 0,
    ollamaAvailable: false,
    improvementPolicy: 'Изменения исходного кода требуют отдельной проверки и подтверждения.'
  };

  const reportPath = path.join(DATA, 'osiris-self-audit.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  state.history.push({
    at: report.createdAt,
    event: 'self-audit',
    result: report
  });

  if (state.history.length > 100) {
    state.history = state.history.slice(-100);
  }

  log(`Самоанализ: знаний ${report.knowledge}, пар ${report.trainingPairs}.`);
}

async function cycle() {
  const state = loadState();
  state.status = 'working';
  state.cycle += 1;
  state.lastStartedAt = new Date().toISOString();
  saveState(state);

  try {
    await runResearch();
    inspectProject(state);

    state.status = 'waiting';
    state.lastCompletedAt = new Date().toISOString();
    state.history.push({
      at: state.lastCompletedAt,
      event: 'cycle-completed'
    });
    saveState(state);
    log(`Цикл ${state.cycle} завершён.`);
  } catch (error) {
    state.status = 'error';
    state.lastError = String(error.message || error);
    state.history.push({
      at: new Date().toISOString(),
      event: 'cycle-error',
      error: state.lastError
    });
    saveState(state);
    log(`Ошибка цикла: ${state.lastError}`);
  }
}

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  acquireLock();

  process.on('SIGTERM', () => {
    log('Получен SIGTERM, завершаю работу.');
    releaseLock();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    releaseLock();
    process.exit(0);
  });

  log(`OSIRIS Core запущен. Интервал: ${INTERVAL / 60000} минут.`);
  await cycle();

  if (once) {
    releaseLock();
    return;
  }

  setInterval(() => {
    if (!globalThis.__osirisCycleRunning) {
      globalThis.__osirisCycleRunning = true;
      cycle().finally(() => {
        globalThis.__osirisCycleRunning = false;
      });
    }
  }, INTERVAL);
}

main().catch(error => {
  log(`Критическая ошибка: ${error.message}`);
  releaseLock();
  process.exitCode = 1;
});
