import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT = path.join(ROOT, '.osiris_data', 'osiris-deep-audit.json');
const SKIP = new Set(['node_modules', '.next', '.git', '.osiris_data']);
const EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json']);

const files = [];
const markers = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIP.has(entry.name)) continue;

    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      walk(full);
    } else if (EXT.has(path.extname(entry.name))) {
      files.push(path.relative(ROOT, full));

      if (files.length > 5000) return;

      if (/\.(js|mjs|cjs|ts|tsx|jsx)$/.test(entry.name)) {
        const lines = fs.readFileSync(full, 'utf8').split('\n');

        lines.forEach((line, i) => {
          if (/\b(TODO|FIXME|XXX)\b/i.test(line)) {
            markers.push({
              file: path.relative(ROOT, full),
              line: i + 1,
              text: line.trim().slice(0, 180)
            });
          }
        });
      }
    }
  }
}

for (const dir of ['src', 'app', 'tools', 'lib']) {
  walk(path.join(ROOT, dir));
}

let pkg = {};
try {
  pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
} catch {}

const git = spawnSync('git', ['status', '--short'], {
  cwd: ROOT,
  encoding: 'utf8'
});

const scripts = pkg.scripts || {};
const recommendations = [];

if (!scripts.test) {
  recommendations.push({
    priority: 'high',
    title: 'Добавить автоматические тесты',
    reason: 'В package.json не найден скрипт test.',
    safeAction: 'Подготовить тесты для API и основных модулей.'
  });
}

if (!scripts.lint) {
  recommendations.push({
    priority: 'medium',
    title: 'Настроить проверку качества кода',
    reason: 'Не найден скрипт lint.',
    safeAction: 'Проверить доступные инструменты и предложить конфигурацию.'
  });
}

if (markers.length) {
  recommendations.push({
    priority: 'medium',
    title: 'Разобрать незавершённые участки',
    reason: `Найдено маркеров TODO/FIXME: ${markers.length}.`,
    safeAction: 'Составить список задач без автоматического изменения файлов.'
  });
}

recommendations.push({
  priority: 'high',
  title: 'Проверить достоверность обучающих данных',
  reason: 'Счётчик verifiedPairs сам по себе не подтверждает независимую проверку фактов.',
  safeAction: 'Разработать отдельную проверку источников и статусов знаний.'
});

const report = {
  createdAt: new Date().toISOString(),
  project: path.basename(ROOT),
  filesScanned: files.length,
  sourceMarkersFound: markers.length,
  markers: markers.slice(0, 200),
  packageScripts: scripts,
  dependencies: Object.keys(pkg.dependencies || {}),
  devDependencies: Object.keys(pkg.devDependencies || {}),
  gitStatus: git.status === 0 ? git.stdout.trim().split('\n').filter(Boolean) : null,
  recommendations,
  safety: {
    sourceFilesModified: false,
    automaticPatchesApplied: false,
    secretsRead: false
  }
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

console.log('OSIRIS: аудит завершён.');
console.log(`Файлов проверено: ${report.filesScanned}`);
console.log(`TODO/FIXME: ${report.sourceMarkersFound}`);
console.log(`Предложений: ${recommendations.length}`);
console.log(`Отчёт: ${OUT}`);

for (const item of recommendations) {
  console.log(`\n[${item.priority}] ${item.title}`);
  console.log(item.reason);
}
