import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportDir = path.join(root, 'reports');
const modules = [
  'Multi-Agent System','Self-Learning','Self-Development',
  'Reasoning Engine','Planning Engine','Decision Engine',
  'Model Router','RAG Engine','Knowledge Graph','Long-Term Memory',
  'AI Programmer','Code Doctor','Security Auditor','Live Code Editor',
  'Auto Debugger','Test Generator','Android Builder','APK Analyzer',
  'APK Editor','Website Builder','API Builder','Universal File Reader',
  'Document Editor','PDF Studio','Office Studio','Archive Manager',
  'Image Studio','OCR Engine','Audio Studio','Video Studio',
  'File Converter','Project Workspace','Voice Assistant',
  'Speech-to-Text','Text-to-Speech','Wake Word','Live Conversation',
  'Web Search','Deep Research','Offline Knowledge Base',
  'Workflow Engine','Task Scheduler','Terminal Controller',
  'System Doctor','Backup Manager','Recovery Manager',
  'Security Center','Sandbox Manager','Privacy Guard','Self-Update',
  'Hot Reload','Data Analyst','SQL Assistant','3D Studio',
  'CAD Assistant','Game Builder','Smart Home','Camera Intelligence',
  'Screen Intelligence','Autonomous Project Manager'
];

function cmd(command, args = []) {
  const r = spawnSync(command, args, {
    cwd: root, encoding: 'utf8', timeout: 60000,
    maxBuffer: 8 * 1024 * 1024
  });
  return {
    code: r.status ?? 1,
    output: ((r.stdout || '') + (r.stderr || '')).trim(),
    error: r.error?.message
  };
}

function exists(command) {
  return cmd('sh', ['-c', `command -v ${command}`]).code === 0;
}

const checks = [];
function check(name, available, detail = '') {
  checks.push({ name, available, detail });
  console.log(`${available ? '[OK]' : '[MISSING]'} ${name}${detail ? ' — ' + detail : ''}`);
}

console.log('\n=== OSIRIS UNIFIED INSTALLER ===');
console.log('Режим: совместимость и подготовка');
console.log('Проект:', root);
console.log('Платформа:', os.platform(), os.arch());

for (const x of ['node','npm','python','python3','git','java',
  'gradle','sdkmanager','adb','aapt','aapt2','apksigner',
  'zipalign','ffmpeg','tesseract','sqlite3','clang','cmake']) {
  check(x, exists(x), exists(x) ? 'найден' : 'не установлен');
}

let pkg = {};
try {
  pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
} catch {
  console.log('[ERROR] package.json отсутствует или повреждён');
}

check('package.json', !!Object.keys(pkg).length);
check('node_modules', fs.existsSync(path.join(root, 'node_modules')));
check('package-lock.json', fs.existsSync(path.join(root, 'package-lock.json')));
check('TypeScript config', fs.existsSync(path.join(root, 'tsconfig.json')));
check('Next.js', !!pkg.dependencies?.next || !!pkg.devDependencies?.next);
check('Capacitor', !!pkg.dependencies?.['@capacitor/core']);
check('Capacitor CLI', !!pkg.devDependencies?.['@capacitor/cli'] ||
  !!pkg.dependencies?.['@capacitor/cli']);

const dirs = ['src/app','src/lib','src/assistant','tools'];
for (const d of dirs) check(d, fs.existsSync(path.join(root, d)));

const found = [];
for (const d of ['src','tools']) {
  const base = path.join(root, d);
  if (!fs.existsSync(base)) continue;
  function walk(dir) {
    for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
      if (['node_modules','.git','.next','.osiris_data','dist','build'].includes(e.name)) continue;
      const p = path.join(dir,e.name);
      if (e.isDirectory()) walk(p);
      else found.push(path.relative(root,p));
    }
  }
  walk(base);
}

const packageList = fs.existsSync(path.join(root,'node_modules'))
  ? cmd('npm',['ls','--depth=0','--json'])
  : {code:1,output:'node_modules отсутствует'};

let typecheck = {code:1,output:'Пропущен: TypeScript или зависимости не установлены'};
if (fs.existsSync(path.join(root,'node_modules','.bin','tsc'))) {
  typecheck = cmd('npx',['tsc','--noEmit','--pretty','false']);
}

const android = {
  java: exists('java'),
  gradle: exists('gradle'),
  sdkmanager: exists('sdkmanager'),
  apksigner: exists('apksigner'),
  zipalign: exists('zipalign')
};

const report = {
  generatedAt: new Date().toISOString(),
  project: root,
  platform: {os:os.platform(),arch:os.arch(),node:process.version},
  checks,
  android,
  projectFiles: found,
  dependencies: packageList,
  typescript: typecheck,
  modules: modules.map(name => ({
    name,
    status: 'NOT_IMPLEMENTED_OR_NOT_VERIFIED'
  })),
  safety: {
    osirisDataModified: false,
    sourceFilesModified: false,
    dependenciesInstalled: false,
    existingFilesDeleted: false
  }
};

fs.mkdirSync(reportDir,{recursive:true});
const json = path.join(reportDir,`unified-install-${stamp}.json`);
const txt = path.join(reportDir,`unified-install-${stamp}.txt`);
fs.writeFileSync(json,JSON.stringify(report,null,2));
fs.writeFileSync(txt,
  'OSIRIS COMPATIBILITY REPORT\n\n' +
  checks.map(x => `${x.available?'OK':'MISSING'} ${x.name}: ${x.detail}`).join('\n') +
  '\n\nTYPESCRIPT:\n' + typecheck.output +
  '\n\nDEPENDENCIES:\n' + packageList.output +
  '\n\nPROJECT FILES:\n' + found.join('\n')
);

console.log('\n=== RESULT ===');
console.log('Модулей в плане:',modules.length);
console.log('Файлов проекта:',found.length);
console.log('TypeScript:',typecheck.code===0?'OK':'ТРЕБУЕТ ВНИМАНИЯ');
console.log('JSON:',json);
console.log('TXT:',txt);
console.log('\nПроверка завершена. Существующий проект не изменён.');
