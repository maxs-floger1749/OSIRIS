import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root=process.cwd();
const dir=path.join(root,'.osiris_data/background');
const lock=path.join(dir,'daemon.json');
const state=path.join(dir,'state.json');
const log=path.join(dir,'cycles.jsonl');
const memory=path.join(root,'.osiris_data/autonomous/memory.jsonl');
const interval=6*60*60*1000;
const timeout=8*60*1000;

fs.mkdirSync(dir,{recursive:true});
fs.mkdirSync(path.dirname(memory),{recursive:true});

const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const write=(f,v)=>fs.writeFileSync(f+'.tmp',JSON.stringify(v,null,2))||fs.renameSync(f+'.tmp',f);
const exists=f=>fs.existsSync(path.join(root,f));
const alive=pid=>{
 try{process.kill(Number(pid),0);return true}catch{return false}
};

const old=read(lock,null);
if(old&&alive(old.pid)){
 console.log('OSIRIS background daemon already running:',old.pid);
 process.exit(0);
}
fs.writeFileSync(lock,JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));

let stopping=false;
for(const sig of ['SIGINT','SIGTERM']){
 process.on(sig,()=>{stopping=true;});
}

const topics=[
 'локальные автономные ИИ-агенты и архитектуры',
 'методы проверки достоверности информации и источников',
 'локальная память и retrieval augmented generation',
 'безопасное самоулучшение программных систем',
 'планирование задач и автономные исполнительные циклы',
 'эффективные малые языковые модели на Android'
];

function run(label,command,args=[],limit=timeout){
 const started=Date.now();
 let result;
 try{
  result=spawnSync(command,args,{
   cwd:root,encoding:'utf8',timeout:limit,
   maxBuffer:4*1024*1024,env:process.env
  });
 }catch(e){
  return {label,ok:false,error:String(e),ms:Date.now()-started};
 }
 const output=((result.stdout||'')+'\n'+(result.stderr||'')).slice(-12000);
 return {
  label,ok:result.status===0&&!result.error,
  code:result.status,error:result.error?.message||null,
  output,ms:Date.now()-started
 };
}

function script(label,file,args=[]){
 if(!exists(file))return {label,ok:false,skipped:true,error:'module_missing'};
 return run(label,process.execPath,[file,...args]);
}

function saveMemory(entry){
 fs.appendFileSync(memory,JSON.stringify({
  id:crypto.randomUUID(),
  createdAt:new Date().toISOString(),
  type:'background_cycle',
  ...entry
 })+'\n');
}

async function cycle(){
 const previous=read(state,{cycle:0});
 const n=(previous.cycle||0)+1;
 const started=new Date().toISOString();
 const results=[];
 const topic=topics[(n-1)%topics.length];

 console.log(`\n=== OSIRIS CYCLE ${n} ===`);

 // Исследование публичных источников, без AI API.
 results.push(script('research','tools/osiris-research.mjs',[topic]));

 // Индексация документов и локальной памяти.
 results.push(script('document_ingest','tools/osiris-document-lab.mjs',['ingest']));
 results.push(script('autonomous_index','tools/osiris-autonomous.mjs',['index']));

 // Контроль качества данных и предложения по улучшению.
 results.push(script('self_audit','tools/osiris-self-audit.mjs'));
 results.push(script('data_audit','tools/osiris-data-audit.mjs'));
 results.push(script('knowledge_gate','tools/osiris-knowledge-gate.mjs'));
 results.push(script('improvement_planner','tools/osiris-improvement-planner.mjs'));

 // Только заранее разрешённые задачи из task-engine.
 results.push(script('safe_task_queue','tools/osiris-task-engine.mjs',['cycle']));

 // Регрессионные проверки.
 results.push(script('quality_tests','tools/osiris-quality.mjs',['run']));
 results.push(script('quality_proposals','tools/osiris-quality.mjs',['propose']));
 results.push(run('project_tests','npm',['test'],timeout));

 const failed=results.filter(x=>!x.ok&&!x.skipped);
 const report={
  cycle:n,startedAt:started,finishedAt:new Date().toISOString(),
  topic,success:failed.length===0,
  completed:results.filter(x=>x.ok).length,
  failed:failed.length,results
 };

 fs.appendFileSync(log,JSON.stringify(report)+'\n');
 write(state,{
  cycle:n,lastStartedAt:started,lastFinishedAt:report.finishedAt,
  lastSuccess:report.success,nextRunAt:new Date(Date.now()+interval).toISOString(),
  completed:report.completed,failed:report.failed
 });
 saveMemory({
  summary:`Фоновый цикл ${n}: тема ${topic}; успешно ${report.completed}; ошибок ${failed.length}.`,
  report:log,success:report.success
 });

 console.log(`Cycle ${n}: ${report.completed} passed, ${failed.length} failed`);
 for(const r of failed)console.log('FAILED:',r.label,r.error||r.code);
}

try{
 while(!stopping){
  await cycle();
  if(stopping)break;
  await new Promise(resolve=>{
   const timer=setTimeout(resolve,interval);
   const check=setInterval(()=>{
    if(stopping){clearInterval(check);clearTimeout(timer);resolve();}
   },1000);
  });
 }
}finally{
 try{fs.unlinkSync(lock)}catch{}
 console.log('OSIRIS daemon stopped');
}
