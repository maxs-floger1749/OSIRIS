import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const queueFile = path.join(root,'.osiris_data','dispatcher-queue.json');
const allowed = {
  STATUS: ['tools/osiris-final-status.mjs'],
  AUDIT: ['tools/osiris-self-audit.mjs'],
  DATA_AUDIT: ['tools/osiris-data-audit.mjs'],
  KNOWLEDGE_GATE: ['tools/osiris-knowledge-gate.mjs'],
  INDEX: ['tools/osiris-autonomous.mjs','index'],
  DOCUMENTS: ['tools/osiris-document-lab.mjs','ingest']
};
fs.mkdirSync(path.dirname(queueFile),{recursive:true});
const read = () => {
  try { return JSON.parse(fs.readFileSync(queueFile,'utf8')); }
  catch { return []; }
};
const write = q => fs.writeFileSync(queueFile,JSON.stringify(q,null,2));
const cmd = process.argv[2] || 'status';
if (cmd === 'add') {
  const task = String(process.argv[3] || '').toUpperCase();
  if (!allowed[task]) {
    console.error('Недопустимая задача. Разрешены: '+Object.keys(allowed).join(', '));
    process.exit(2);
  }
  const q = read();
  q.push({id:Date.now(),task,status:'pending',createdAt:new Date().toISOString()});
  write(q);
  console.log('Добавлено:',task);
} else if (cmd === 'run') {
  const q = read();
  const task = q.find(x => x.status === 'pending');
  if (!task) { console.log('Очередь пуста'); process.exit(0); }
  task.status = 'running';
  write(q);
  const spec = allowed[task.task];
  const script = path.join(root,spec[0]);
  const args = spec.slice(1);
  if (!fs.existsSync(script)) {
    task.status='missing';
    task.error='Модуль не найден: '+spec[0];
  } else {
    const r = spawnSync(process.execPath,[script,...args],{cwd:root,encoding:'utf8',timeout:120000});
    task.status = r.status === 0 ? 'done' : 'error';
    task.exitCode = r.status;
    task.output = (r.stdout || '').slice(-4000);
    task.error = (r.stderr || '').slice(-2000);
  }
  task.finishedAt = new Date().toISOString();
  write(q);
  console.log(JSON.stringify(task,null,2));
} else {
  console.log(JSON.stringify(read(),null,2));
}
