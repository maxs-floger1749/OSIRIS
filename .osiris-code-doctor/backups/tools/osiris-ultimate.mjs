import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';

const ROOT=process.cwd();
const DATA=path.join(ROOT,'.osiris_data/ultimate');
const REPORTS=path.join(DATA,'reports');
fs.mkdirSync(REPORTS,{recursive:true});

const MODULES={
 research:['tools/osiris-research.mjs',['современные локальные автономные ИИ-системы']],
 documents:['tools/osiris-document-lab.mjs',['ingest']],
 index:['tools/osiris-autonomous.mjs',['index']],
 audit:['tools/osiris-self-audit.mjs',[]],
 dataAudit:['tools/osiris-data-audit.mjs',[]],
 knowledgeGate:['tools/osiris-knowledge-gate.mjs',[]],
 planner:['tools/osiris-improvement-planner.mjs',[]],
 dispatcher:['tools/osiris-dispatcher.mjs',['run']],
 quality:['tools/osiris-quality.mjs',['run']],
 monitor:['tools/osiris-monitor.mjs',[]]
};

const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const write=(f,v)=>{
 const tmp=f+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(v,null,2));
 fs.renameSync(tmp,f);
};
const run=(name,file,args=[],timeout=480000)=>{
 if(!fs.existsSync(file))return {name,status:'missing',file};
 const r=spawnSync(process.execPath,[file,...args],{
  cwd:ROOT,encoding:'utf8',timeout,maxBuffer:4*1024*1024
 });
 return {
  name,status:r.status===0&&!r.error?'ok':'error',
  exitCode:r.status,
  error:r.error?.message||r.stderr?.slice(-2500)||null,
  output:(r.stdout||'').slice(-4000)
 };
};

function check(){
 return Object.entries(MODULES).map(([name,[file]])=>{
  if(!fs.existsSync(file))return {name,status:'missing'};
  const r=spawnSync(process.execPath,['--check',file],{
   cwd:ROOT,encoding:'utf8',timeout:30000
  });
  return {name,status:r.status===0?'ok':'error',
   error:r.stderr?.slice(-1000)||null};
 });
}

function snapshot(){
 const id=new Date().toISOString().replaceAll(':','-');
 const dest=path.join(DATA,'backups',id);
 fs.mkdirSync(dest,{recursive:true});
 for(const [name,[file]] of Object.entries(MODULES)){
  if(!fs.existsSync(file))continue;
  const target=path.join(dest,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(file,target);
 }
 const manifest={id,createdAt:new Date().toISOString(),
  files:Object.values(MODULES).map(x=>x[0]).filter(fs.existsSync)};
 write(path.join(dest,'manifest.json'),manifest);
 return manifest;
}

function cycle(){
 const lock=path.join(DATA,'cycle.lock');
 if(fs.existsSync(lock)){
  const old=read(lock,{});
  try{process.kill(old.pid,0);return {skipped:true,reason:'cycle already running',pid:old.pid};}
  catch{fs.rmSync(lock,{force:true});}
 }
 fs.writeFileSync(lock,JSON.stringify({pid:process.pid,at:new Date().toISOString()}));
 try{
  const before=check();
  const results=[];
  for(const [name,[file,args]] of Object.entries(MODULES)){
   if(name==='dispatcher' && !fs.existsSync(file))continue;
   results.push(run(name,file,args));
  }
  const after=check();
  const report={
   id:crypto.randomUUID(),
   startedAt:new Date().toISOString(),
   finishedAt:new Date().toISOString(),
   syntax:before,
   results,
   syntaxAfter:after,
   successful:results.filter(x=>x.status==='ok').length,
   failed:results.filter(x=>x.status==='error').length,
   missing:results.filter(x=>x.status==='missing').length,
   productionFilesAutomaticallyModified:false
  };
  const file=path.join(REPORTS,Date.now()+'.json');
  write(file,report);
  fs.appendFileSync(path.join(DATA,'history.jsonl'),JSON.stringify(report)+'\n');
  write(path.join(DATA,'latest.json'),report);
  return report;
 }finally{fs.rmSync(lock,{force:true});}
}

function status(){
 const bg=read('.osiris_data/background/state.json',{});
 const core=read('.osiris_data/osiris-core.json',{});
 const queue=read('.osiris_data/dispatcher/queue.json',[]);
 const latest=read(path.join(DATA,'latest.json'),null);
 return {
  checkedAt:new Date().toISOString(),
  background:bg,core,
  queue:{
   total:queue.length,
   pending:queue.filter(x=>x.status==='pending').length,
   completed:queue.filter(x=>x.status==='completed').length,
   failed:queue.filter(x=>x.status==='failed').length
  },
  latest,
  modules:check()
 };
}

const [cmd,...args]=process.argv.slice(2);
if(cmd==='cycle')console.log(JSON.stringify(cycle(),null,2));
else if(cmd==='check')console.log(JSON.stringify(check(),null,2));
else if(cmd==='status')console.log(JSON.stringify(status(),null,2));
else if(cmd==='snapshot')console.log(JSON.stringify(snapshot(),null,2));
else if(cmd==='report')console.log(JSON.stringify(read(path.join(DATA,'latest.json'),{}),null,2));
else if(cmd==='add'){
 const action=args[0]||'';
 const r=run('add','tools/osiris-dispatcher.mjs',['add',action,...args.slice(1)]);
 console.log(JSON.stringify(r,null,2));
}else{
 console.log('OSIRIS ULTIMATE: cycle | check | status | snapshot | report | add ACTION [topic]');
}
