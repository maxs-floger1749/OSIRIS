import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';

const ROOT=process.cwd();
const BASE=path.join(ROOT,'.osiris_data/ultimate');
const REPORTS=path.join(BASE,'reports');
fs.mkdirSync(REPORTS,{recursive:true});

const MODULES={
 research:['tools/osiris-research.mjs',['локальные автономные ИИ-агенты']],
 documents:['tools/osiris-document-lab.mjs',['ingest']],
 index:['tools/osiris-autonomous.mjs',['index']],
 audit:['tools/osiris-self-audit.mjs',[]],
 dataAudit:['tools/osiris-data-audit.mjs',[]],
 gate:['tools/osiris-knowledge-gate.mjs',[]],
 planner:['tools/osiris-improvement-planner.mjs',[]],
 quality:['tools/osiris-quality.mjs',['run']],
 dispatcher:['tools/osiris-dispatcher.mjs',['run']],
 monitor:['tools/osiris-monitor.mjs',[]]
};

const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const write=(f,v)=>{
 const tmp=f+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(v,null,2));
 fs.renameSync(tmp,f);
};
const exists=f=>fs.existsSync(path.join(ROOT,f));

function execute(name,file,args=[],timeout=480000){
 if(!exists(file))return {name,status:'missing',file};
 const r=spawnSync(process.execPath,[file,...args],{
  cwd:ROOT,encoding:'utf8',timeout,maxBuffer:4*1024*1024
 });
 return {
  name,status:r.status===0&&!r.error?'passed':'failed',
  exitCode:r.status,
  error:r.error?.message||r.stderr?.slice(-2500)||null,
  output:(r.stdout||'').slice(-2500)
 };
}

function syntax(){
 return Object.entries(MODULES).map(([name,[file]])=>{
  if(!exists(file))return {name,status:'missing'};
  const r=spawnSync(process.execPath,['--check',file],{
   cwd:ROOT,encoding:'utf8',timeout:30000
  });
  return {name,status:r.status===0?'passed':'failed',
   error:r.stderr?.slice(-1500)||null};
 });
}

function dataStatus(){
 const files=[
  '.osiris_data/autonomous/memory.jsonl',
  '.osiris_data/autonomous/documents.jsonl',
  '.osiris_data/research-evidence.jsonl',
  '.osiris_data/claims-review.jsonl',
  '.osiris_data/document-lab/knowledge.jsonl',
  '.osiris_data/knowledge-approved.jsonl',
  '.osiris_data/knowledge-review-queue.jsonl'
 ];
 return files.map(file=>{
  const full=path.join(ROOT,file);
  if(!fs.existsSync(full))return {file,exists:false,records:0};
  const lines=fs.readFileSync(full,'utf8').split('\n').filter(Boolean);
  let valid=0,invalid=0;
  for(const line of lines){
   try{JSON.parse(line);valid++}catch{invalid++}
  }
  return {file,exists:true,records:lines.length,valid,invalid};
 });
}

function packageStatus(){
 const pkg=read(path.join(ROOT,'package.json'),{});
 const names=Object.keys(pkg.dependencies||{});
 const dev=Object.keys(pkg.devDependencies||{});
 return {
  node:process.version,
  npm:spawnSync('npm',['--version'],{encoding:'utf8'}).stdout?.trim()||'unknown',
  scripts:Object.keys(pkg.scripts||{}),
  dependencyCount:names.length,
  devDependencyCount:dev.length
 };
}

function cycle(){
 const lock=path.join(BASE,'unified-cycle.lock');
 if(fs.existsSync(lock)){
  const old=read(lock,{});
  try{process.kill(old.pid,0);return {skipped:true,reason:'cycle already running'};}
  catch{fs.rmSync(lock,{force:true});}
 }
 fs.writeFileSync(lock,JSON.stringify({pid:process.pid}));
 try{
  const startedAt=new Date().toISOString();
  const syntaxBefore=syntax();
  const results=[];
  for(const [name,[file,args]] of Object.entries(MODULES)){
   if(name==='research' && process.env.OSIRIS_RESEARCH!=='1')continue;
   results.push(execute(name,file,args));
  }
  const report={
   id:crypto.randomUUID(),startedAt,
   finishedAt:new Date().toISOString(),
   syntax:syntaxBefore,
   data:dataStatus(),
   results,
   passed:results.filter(x=>x.status==='passed').length,
   failed:results.filter(x=>x.status==='failed').length,
   missing:results.filter(x=>x.status==='missing').length,
   automaticProductionEdits:false
  };
  write(path.join(REPORTS,'latest-cycle.json'),report);
  fs.appendFileSync(path.join(BASE,'history.jsonl'),JSON.stringify(report)+'\n');
  return report;
 }finally{fs.rmSync(lock,{force:true});}
}

function status(){
 return {
  checkedAt:new Date().toISOString(),
  environment:packageStatus(),
  modules:syntax(),
  data:dataStatus(),
  latest:read(path.join(REPORTS,'latest-cycle.json'),null),
  core:read(path.join(ROOT,'.osiris_data/osiris-core.json'),null),
  background:read(path.join(ROOT,'.osiris_data/background/state.json'),null)
 };
}

const [cmd,...args]=process.argv.slice(2);
if(cmd==='check')console.log(JSON.stringify(status(),null,2));
else if(cmd==='cycle')console.log(JSON.stringify(cycle(),null,2));
else if(cmd==='report')console.log(JSON.stringify(read(path.join(REPORTS,'latest-cycle.json'),{}),null,2));
else if(cmd==='add'){
 const action=args.shift()||'';
 const r=execute('add','tools/osiris-dispatcher.mjs',['add',action,...args],30000);
 console.log(JSON.stringify(r,null,2));
}else if(cmd==='daemon'){
 console.log('Use tools/osiris-unified-daemon.sh to start the scheduler.');
}else{
 console.log('Commands: check | cycle | report | add ACTION [topic]');
}
