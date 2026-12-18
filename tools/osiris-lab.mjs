import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';

const root=process.cwd();
const base=path.join(root,'.osiris_data/evolution/lab');
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const dir=path.join(base,stamp);
fs.mkdirSync(dir,{recursive:true});

const files=[
 'tools/osiris-research.mjs','tools/osiris-verify.mjs',
 'tools/osiris-memory.mjs','tools/osiris-engine-hub.mjs',
 'tools/osiris-evolution.mjs'
];

const manifest=[];
for(const f of files){
 if(!fs.existsSync(f))continue;
 const target=path.join(dir,f);
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.copyFileSync(f,target);
 manifest.push({
  file:f,
  sha256:crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')
 });
 const check=spawnSync(process.execPath,['--check',target],{encoding:'utf8'});
 manifest.at(-1).syntax=check.status===0?'passed':'failed';
}
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({
 createdAt:new Date().toISOString(),files:manifest,
 productionChanged:false
},null,2));
console.log(JSON.stringify({lab:dir,files:manifest},null,2));
