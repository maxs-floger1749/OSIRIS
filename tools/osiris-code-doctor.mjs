import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const reportDir = path.join(root, 'reports');
const backupDir = path.join(root, '.osiris-code-doctor', 'backups');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const report = [];
const findings = [];
const ignored = new Set([
  'node_modules', '.git', '.next', 'dist', 'build',
  '.osiris_data', '.osiris-code-doctor', 'reports'
]);

function log(s = '') {
  report.push(String(s));
  console.log(s);
}

function run(cmd, args, timeout = 120000) {
  const r = spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    timeout,
    maxBuffer: 10 * 1024 * 1024
  });
  return {
    code: r.status ?? 1,
    output: (r.stdout || '') + (r.stderr || ''),
    error: r.error?.message
  };
}

function walk(dir, out = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }

  for (const e of entries) {
    if (ignored.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile() &&
      /\.(js|jsx|ts|tsx|mjs|cjs|json|py|sh|java|kt|go|rs|php|sql)$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

function finding(level, file, message) {
  findings.push({ level, file, message });
  log(`[${level}] ${file}: ${message}`);
}

function backupFile(file) {
  const relative = path.relative(root, file);
  const target = path.join(backupDir, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(file, target);
}

log('=== OSIRIS CODE DOCTOR ===');
log(`Date: ${new Date().toISOString()}`);
log('');

const files = walk(root);
log(`Files scanned: ${files.length}`);
log('');

for (const file of files) {
  const rel = path.relative(root, file);
  let source;
  try { source = fs.readFileSync(file, 'utf8'); }
  catch { continue; }

  if (/\beval\s*\(/.test(source))
    finding('HIGH', rel, 'Обнаружен eval(): риск выполнения произвольного кода');

  if (/new Function\s*\(/.test(source))
    finding('HIGH', rel, 'Обнаружен new Function(): динамическое выполнение кода');

  if (/child_process/.test(source) && /exec\s*\(/.test(source))
    finding('REVIEW', rel, 'Проверьте выполнение системных команд и обработку пользовательского ввода');

  if (/dangerouslySetInnerHTML/.test(source))
    finding('REVIEW', rel, 'Проверьте защиту HTML от XSS');

  if (/innerHTML\s*=/.test(source))
    finding('REVIEW', rel, 'Проверьте присваивание innerHTML');

  if (/(api[_-]?key|secret|password|token)\s*[:=]\s*['"][A-Za-z0-9_\-/.+=]{12,}['"]/i.test(source))
    finding('HIGH', rel, 'Возможный секрет или токен в исходном коде');

  if (/https?:\/\/(?!localhost|127\.0\.0\.1)/i.test(source) &&
      /fetch\s*\(/.test(source))
    finding('REVIEW', rel, 'Проверьте сетевые запросы и отсутствие скрытой отправки локальных данных');
}

log('');
log('=== TYPESCRIPT ===');
if (fs.existsSync(path.join(root, 'node_modules', '.bin', 'tsc'))) {
  const r = run('npx', ['tsc', '--noEmit', '--pretty', 'false']);
  log(r.output || `TypeScript exit code: ${r.code}`);
  if (r.code !== 0) finding('ERROR', 'TypeScript', 'Проверка типов не пройдена');
} else {
  log('TypeScript compiler не установлен — проверка пропущена');
}

log('');
log('=== ESLINT SAFE FIX ===');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (fs.existsSync(path.join(root, 'node_modules', '.bin', 'eslint'))) {
  const eslintFiles = files.filter(f => /\.(js|jsx|ts|tsx|mjs|cjs)$/.test(f));
  for (const file of eslintFiles) backupFile(file);
  const r = run('npx', ['eslint', ...eslintFiles.map(f => path.relative(root, f)), '--fix'], 180000);
  log(r.output || `ESLint exit code: ${r.code}`);
  if (r.code !== 0) finding('REVIEW', 'ESLint', 'Остались замечания или ошибки ESLint');
  else log('Безопасные автоматические исправления ESLint применены; исходники сохранены в резервной копии.');
} else {
  log('ESLint не установлен — автоматическое форматирование не выполнялось');
}

log('');
log('=== NPM SECURITY AUDIT ===');
if (fs.existsSync(path.join(root, 'package-lock.json'))) {
  const r = run('npm', ['audit', '--json'], 180000);
  try {
    const data = JSON.parse(r.output);
    const v = data.metadata?.vulnerabilities || {};
    log(`Critical: ${v.critical || 0}`);
    log(`High: ${v.high || 0}`);
    log(`Moderate: ${v.moderate || 0}`);
    log(`Low: ${v.low || 0}`);
    if ((v.critical || 0) + (v.high || 0) > 0)
      finding('HIGH', 'npm dependencies', 'Обнаружены критические или высокие уязвимости зависимостей');
  } catch {
    log(r.output || 'Не удалось получить результат npm audit');
  }
} else {
  log('package-lock.json отсутствует — npm audit пропущен');
}

log('');
log('=== SUMMARY ===');
log(`Findings: ${findings.length}`);
log(`Backup: ${path.relative(root, backupDir)}/${stamp}`);

const reportPath = path.join(reportDir, `code-doctor-${stamp}.txt`);
fs.mkdirSync(reportDir, { recursive: true });
fs.writeFileSync(reportPath, report.join('\n') + '\n', 'utf8');
fs.writeFileSync(
  path.join(reportDir, `code-doctor-${stamp}.json`),
  JSON.stringify({ date: stamp, scanned: files.length, findings }, null, 2)
);

log(`Report: ${path.relative(root, reportPath)}`);
log('');
log('Проверка завершена. Исправления ESLint сохранены с резервными копиями.');
log('Уязвимости зависимостей и логические ошибки автоматически не маскируются.');
