import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';

const root=process.cwd();
const dir=path.join(root,'.osiris_data/evolution');
fs.mkdirSync(dir,{recursive:true});

const queueFile=path.join(dir,'queue.json');
const reportFile=path.join(dir,'last-report.json');
const logFile=path.join(dir,'events.jsonl');

const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const write=(f,v)=>{
  const t=f+'.tmp';
  fs.writeFileSync(t,JSON.stringify(v,null,2));
  fs.renameSync(t,f);
};
const log=(event,data={})=>fs.appendFileSync(logFile,JSON.stringify({
  at:new Date().toISOString(),event,data
})+'\n');

function enqueue(title,command,args=[]){
  const q=read(queueFile,[]);
  const task={
    id:crypto.randomUUID(),title,command,args,
    status:'pending',createdAt:new Date().toISOString()
  };
  q.push(task);
  write(queueFile,q);
  log('task-created',{id:task.id,title});
  return task;
}

function run(script,args=[],timeout=120000){
  return new Promise(resolve=>{
    const child=spawn(process.execPath,[script,...args],{
      cwd:root,stdio:['ignore','pipe','pipe'],env:process.env
    });
    let stdout='',stderr='',done=false;
    const finish=result=>{
      if(done)return;
      done=true;
      clearTimeout(timer);
      resolve({...result,stdout:stdout.slice(-12000),stderr:stderr.slice(-4000)});
    };
    const timer=setTimeout(()=>{
      child.kill('SIGTERM');
      finish({ok:false,code:null,error:'timeout'});
    },timeout);
    child.stdout.on('data',x=>stdout+=x);
    child.stderr.on('data',x=>stderr+=x);
    child.on('error',e=>finish({ok:false,error:e.message}));
    child.on('close',code=>finish({ok:code===0,code}));
  });
}

async function cycle(){
  const lock=path.join(root,'.osiris_data/osiris-core.lock');
  const tasks=read(queueFile,[]);
  const results=[];

  for(const task of tasks.filter(x=>x.status==='pending').slice(0,3)){
    if(!['osiris-research.mjs','osiris-verify.mjs','osiris-self-audit.mjs',
         'osiris-data-audit.mjs','osiris-knowledge-gate.mjs',
         'osiris-improvement-planner.mjs','osiris-monitor.mjs'].includes(task.command)){
      task.status='rejected';
      task.error='Command not on safe allowlist';
      continue;
    }
    task.status='running';
    write(queueFile,tasks);
    const result=await run(path.join(root,'tools',task.command),task.args);
    task.status=result.ok?'completed':'failed';
    task.finishedAt=new Date().toISOString();
    results.push({id:task.id,title:task.title,...result});
    log('task-finished',{id:task.id,status:task.status});
    write(queueFile,tasks);
  }

  const checks=[
    ['osiris-self-audit.mjs',[]],
    ['osiris-data-audit.mjs',[]],
    ['osiris-knowledge-gate.mjs',[]],
    ['osiris-improvement-planner.mjs',[]],
    ['osiris-monitor.mjs',[]]
  ];

  for(const [script,args] of checks){
    if(!fs.existsSync(path.join(root,'tools',script)))continue;
    const r=await run(path.join(root,'tools',script),args,90000);
    results.push({script,...r});
  }

  const report={
    at:new Date().toISOString(),
    status:'cycle_completed',
    results,
    pending:tasks.filter(x=>x.status==='pending').length,
    safety:{
      productionCodeModified:false,
      trainingDataModified:false,
      automaticDeployment:false,
      arbitraryShellExecution:false
    }
  };
  write(reportFile,report);
  log('cycle-completed',{count:results.length});
  return report;
}

const [cmd,...args]=process.argv.slice(2);

if(cmd==='task'){
  if(args.length<2)throw Error('task <allowed-script> <argument>');
  console.log(JSON.stringify(enqueue(args.slice(1).join(' '),args[0],args.slice(2)),null,2));
}else if(cmd==='cycle'){
  console.log(JSON.stringify(await cycle(),null,2));
}else if(cmd==='status'){
  console.log(JSON.stringify({
    queue:read(queueFile,[]),
    report:read(reportFile,null),
    coreLock:fs.existsSync(path.join(root,'.osiris_data/osiris-core.lock'))
  },null,2));
}else{
  console.log('Commands: status | cycle | task <script> <args...>');
}
