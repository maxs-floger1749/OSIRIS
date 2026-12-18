import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const reportDir = path.join(root, 'reports');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const results = [];

function run(cmd, args = []) {
  const r = spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 8 * 1024 * 1024
  });
  return {
    code: r.status ?? 1,
    text: ((r.stdout || '') + (r.stderr || '')).trim()
  };
}

function section(name, data) {
  results.push({ name, ...data });
  console.log(`\n===== ${name} =====`);
  console.log(data.text || '(нет данных)');
}

function commandInfo(cmd) {
  return run('sh', ['-c', `command -v ${cmd} 2>/dev/null || true`]);
}

console.log('OSIRIS SYSTEM DOCTOR');
console.log('Дата:', new Date().toISOString());
console.log('Платформа:', os.platform(), os.arch());
console.log('Node:', process.version);

section('TERMUX PACKAGES', run('sh', [
  '-c', 'command -v dpkg >/dev/null && dpkg-query -W -f="${binary:Package}\\t${Version}\\n" 2>/dev/null || echo "dpkg недоступен"'
]));

section('ANDROID TOOLS', run('sh', [
  '-c',
  'for x in java javac gradle sdkmanager adb aapt aapt2 apksigner zipalign d8; do printf "%-15s " "$x"; command -v "$x" || true; done'
]));

section('DEVELOPMENT TOOLS', run('sh', [
  '-c',
  'for x in node npm npx python python3 pip git clang gcc make cmake rustc cargo go php ruby perl bash curl wget jq sqlite3 ffmpeg tesseract; do printf "%-15s " "$x"; command -v "$x" || true; done'
]));

section('NODE DEPENDENCIES', run('npm', ['ls', '--depth=0']));

section('NPM AUDIT', run('npm', ['audit', '--omit=dev']));

section('TYPESCRIPT', run('npx', ['tsc', '--noEmit', '--pretty', 'false']));

section('GIT STATUS', run('git', ['status', '--short']));

section('PROJECT SCRIPTS', {
  text: JSON.stringify(
    JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts || {},
    null, 2
  )
});

section('PYTHON PACKAGES', run('python', ['-m', 'pip', 'list', '--format=columns']));

section('DISK SPACE', run('df', ['-h', root]));

section('MEMORY', {
  text: `Total: ${(os.totalmem() / 1024 ** 3).toFixed(2)} GB\nFree: ${(os.freemem() / 1024 ** 3).toFixed(2)} GB`
});

section('PROJECT MODULES', {
  text: (() => {
    const ignored = new Set([
      'node_modules', '.git', '.next', '.osiris_data',
      'dist', 'build', 'reports'
    ]);
    const found = [];
    function walk(dir) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ignored.has(e.name)) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(js|jsx|ts|tsx|mjs|cjs|py|kt|java|sh)$/.test(e.name))
          found.push(path.relative(root, p));
      }
    }
    for (const d of ['src', 'tools']) {
      if (fs.existsSync(path.join(root, d))) walk(path.join(root, d));
    }
    return found.join('\n');
  })()
});

fs.mkdirSync(reportDir, { recursive: true });

const output = {
  generatedAt: new Date().toISOString(),
  system: {
    platform: os.platform(),
    architecture: os.arch(),
    node: process.version
  },
  checks: results
};

const jsonPath = path.join(reportDir, `system-doctor-${stamp}.json`);
const textPath = path.join(reportDir, `system-doctor-${stamp}.txt`);

fs.writeFileSync(jsonPath, JSON.stringify(output, null, 2));
fs.writeFileSync(textPath, results.map(x =>
  `===== ${x.name} =====\n${x.text || ''}`
).join('\n\n'));

console.log('\n===== ГОТОВО =====');
console.log('JSON:', jsonPath);
console.log('TXT:', textPath);
console.log('Проверок:', results.length);
