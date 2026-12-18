import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import {spawnSync} from 'node:child_process';

const ROOT=process.cwd();
const DIR=path.join(ROOT,'.osiris_data/autonomous');
const FILE=path.join(DIR,'advanced-tasks.json');
const LOG=path.join(DIR,'task-events.jsonl');
fs.mkdirSync(DIR,{recursive:true});

const read=()=>{
 try{return JSON.parse(fs.readFileSync(FILE,'utf8'))}
 catch{return []}
};
const save=x=>{
 const tmp=FILE+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(x,null,2));
 fs.renameSync(tmp,FILE);
};
const event=(type,data={})=>
 fs.appendFileSync(LOG,JSON.stringify({
  at:new Date().toISOString(),type,data
 })+'\n');

const allowed={
 INDEX:{file:'tools/osiris-autonomous.mjs',args:['index']},
 STATUS:{file:'tools/osiris-autonomous.mjs',args:['status']},
 AUDIT:{file:'tools/osiris-self-audit.mjs',args:[]},
 DATA_AUDIT:{file:'tools/osiris-data-audit.mjs',args:[]},
 KNOWLEDGE_GATE:{file:'tools/osiris-knowledge-gate.mjs',args:[]},
 LAB:{file:'tools/osiris-lab.mjs',args:[]}
};

function add(title,steps,priority=5){
 if(!Array.isArray(steps)||!steps.length)throw Error('Нет шагов');
 for(const s of steps)if(!allowed[s.action])throw Error('Запрещённое действие: '+s.action);
 const tasks=read();
 const task={
  id:crypto.randomUUID(),title,priority,
  steps:steps.map((s,i)=>({
   id:i+1,action:s.action,status:'pending',attempts:0
  })),
  status:'pending',createdAt:new Date().toISOString()
 };
 tasks.push(task);save(tasks);event('created',{id:task.id,title});
 return task;
}

function execute(action){
 const spec=allowed[action];
 if(!spec)throw Error('Действие запрещено');
 if(!fs.existsSync(path.join(ROOT,spec.file)))return {ok:false,error:'Модуль отсутствует'};
 const r=spawnSync(process.execPath,[path.join(ROOT,spec.file),...spec.args],{
  cwd:ROOT,encoding:'utf8',timeout:120000,
  maxBuffer:1024*1024
 });
 return {
  ok:r.status===0&&!r.error,
  output:(r.stdout||'').slice(-4000),
  error:r.error?.message||(r.stderr||'').slice(-2000)
 };
}

function cycle(){
 const tasks=read();
 const pending=tasks.filter(t=>t.status==='pending'||t.status==='running')
  .sort((a,b)=>b.priority-a.priority);

 let executed=0;
 for(const task of pending.slice(0,2)){
  task.status='running';
  for(const step of task.steps){
   if(step.status==='completed')continue;
   if(step.attempts>=2){task.status='failed';break;}
   step.attempts++;
   const result=execute(step.action);
   step.lastResult=result;
   step.status=result.ok?'completed':'failed';
   event('step',{task:task.id,action:step.action,ok:result.ok});
   if(!result.ok){
    task.status='pending';
    break;
   }
   executed++;
  }
  if(task.steps.every(s=>s.status==='completed')){
   task.status='completed';
   task.finishedAt=new Date().toISOString();
  }
  save(tasks);
 }
 return {
  executed,
  tasks:tasks.map(t=>({
   id:t.id,title:t.title,status:t.status,
   steps:t.steps.map(s=>({action:s.action,status:s.status}))
  }))
 };
}

function status(){
 const tasks=read();
 return {
  resources:{
   freeMemoryMB:Math.round(os.freemem()/1048576),
   totalMemoryMB:Math.round(os.totalmem()/1048576),
   cpus:os.cpus().length
  },
  total:tasks.length,
  pending:tasks.filter(t=>t.status==='pending').length,
  completed:tasks.filter(t=>t.status==='completed').length,
  failed:tasks.filter(t=>t.status==='failed').length
 };
}

const [cmd,...args]=process.argv.slice(2);
if(cmd==='add'){
 const title=args[0]||'OSIRIS maintenance';
 const steps=(args[1]||'INDEX,STATUS,LAB').split(',').map(action=>({action}));
 console.log(JSON.stringify(add(title,steps),null,2));
}else if(cmd==='cycle'){
 console.log(JSON.stringify(cycle(),null,2));
}else if(cmd==='status'){
 console.log(JSON.stringify(status(),null,2));
}else if(cmd==='selftest'){
 const t=add('Engine self-test',[{action:'STATUS'}]);
 console.log({ok:!!t.id,status:status()});
}else{
 console.log('Commands: add "title" "INDEX,STATUS,LAB" | cycle | status | selftest');
}
