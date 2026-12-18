import fs from 'node:fs';

const files=[
 '.osiris_data/engine-registry.json',
 '.osiris_data/osiris-system-status.json',
 '.osiris_data/osiris-autonomy-report.json',
 '.osiris_data/verification-last-report.json',
 '.osiris_data/evolution/last-report.json',
 '.osiris_data/evolution/memory.jsonl',
 '.osiris_data/research-evidence.jsonl'
];
const result={at:new Date().toISOString(),components:{}};
for(const f of files){
 result.components[f]={
  exists:fs.existsSync(f),
  bytes:fs.existsSync(f)?fs.statSync(f).size:0
 };
}
result.coreLock=fs.existsSync('.osiris_data/osiris-core.lock');
console.log(JSON.stringify(result,null,2));
