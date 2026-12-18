import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import readline from 'node:readline';

const ROOT=process.cwd();
const MODEL=path.join(ROOT,'.osiris_data/models/qwen2.5-0.5b-instruct-q4_k_m.gguf');
const MEMORY=path.join(ROOT,'.osiris_data/autonomous/memory.jsonl');
const LOCAL_MEMORY=path.join(ROOT,'.osiris_data/final/memory.jsonl');
const DOCS=[
 '.osiris_data/autonomous/documents.jsonl',
 '.osiris_data/document-lab/knowledge.jsonl',
 '.osiris_data/research-evidence.jsonl',
 '.osiris_data/claims-review.jsonl',
 '.osiris_data/knowledge-approved.jsonl',
 '.osiris_data/knowledge-review-queue.jsonl'
];
const BIN=process.env.OSIRIS_LLAMA||
 (spawnSync('sh',['-c','command -v llama-cli'],{encoding:'utf8'}).stdout||'').trim()||
 path.join(os.homedir(),'bin/llama-cli');

function tokens(s){
 return [...new Set((s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]))];
}
function flatten(x){
 if(typeof x==='string')return x;
 if(typeof x==='number'||typeof x==='boolean')return String(x);
 if(Array.isArray(x))return x.map(flatten).join(' ');
 if(x&&typeof x==='object')return Object.entries(x)
  .filter(([k])=>!/(password|secret|token|api.?key|authorization)/i.test(k))
  .map(([k,v])=>k+': '+flatten(v)).join(' ');
 return '';
}
function retrieve(query,limit=6){
 const q=tokens(query);
 const results=[];
 for(const file of DOCS){
  const full=path.join(ROOT,file);
  if(!fs.existsSync(full))continue;
  const lines=fs.readFileSync(full,'utf8').split('\n');
  for(const line of lines){
   if(!line.trim())continue;
   try{
    const obj=JSON.parse(line);
    const text=flatten(obj).slice(0,6000);
    const words=tokens(text);
    const score=q.filter(t=>words.includes(t)).length;
    if(score>0)results.push({file,score,text});
   }catch{}
  }
 }
 if(fs.existsSync(LOCAL_MEMORY)){
  for(const line of fs.readFileSync(LOCAL_MEMORY,'utf8').split('\n')){
   try{
    const obj=JSON.parse(line),text=flatten(obj);
    const words=tokens(text);
    const score=q.filter(t=>words.includes(t)).length;
    if(score>0)results.push({file:'local-memory',score,text});
   }catch{}
  }
 }
 return results.sort((a,b)=>b.score-a.score).slice(0,limit);
}
function ask(question){
 if(!fs.existsSync(MODEL))throw Error('Local model missing: '+MODEL);
 const evidence=retrieve(question);
 const context=evidence.map((x,i)=>
  `[${i+1}] Source: ${x.file}\n${x.text}`
 ).join('\n\n').slice(0,9000);
 const prompt=`You are OSIRIS, a local offline assistant.
Answer in the user's language. Be precise and honest.
Do not invent facts or sources. Distinguish evidence from assumptions.
If the supplied context does not answer the question, say so.
Use only this retrieved context as external evidence.

RETRIEVED LOCAL KNOWLEDGE:
${context||'No matching local documents found.'}

USER QUESTION:
${question}

OSIRIS ANSWER:`;
 const r=spawnSync(BIN,[
  '-m',MODEL,'-c','2048','-n','256',
  '--temp','0.5','-p',prompt
 ],{cwd:ROOT,encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(r.stderr||'llama-cli failed');
 return {
  answer:(r.stdout||'').trim(),
  evidence:evidence.map(x=>({file:x.file,score:x.score})),
  mode:'local-model',
  externalAIAPI:false
 };
}
function remember(text){
 if(!text.trim())throw Error('Empty memory');
 fs.mkdirSync(path.dirname(LOCAL_MEMORY),{recursive:true});
 const entry={id:cryptoId(),at:new Date().toISOString(),text,type:'user_note'};
 fs.appendFileSync(LOCAL_MEMORY,JSON.stringify(entry)+'\n');
 return entry;
}
function cryptoId(){
 return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
}
function status(){
 return {
  modelExists:fs.existsSync(MODEL),
  modelBytes:fs.existsSync(MODEL)?fs.statSync(MODEL).size:0,
  llamaBinary:BIN,
  llamaExists:fs.existsSync(BIN)||!!spawnSync('sh',['-c',`command -v "${BIN}"`]).status===0,
  memoryExists:fs.existsSync(LOCAL_MEMORY),
  indexedSources:DOCS.map(f=>({file:f,exists:fs.existsSync(f)})),
  ramFreeMB:Math.round(os.freemem()/1048576),
  externalAIAPI:false
 };
}
const [cmd,...args]=process.argv.slice(2);
if(cmd==='status')console.log(JSON.stringify(status(),null,2));
else if(cmd==='search'){
 console.log(JSON.stringify(retrieve(args.join(' '),10),null,2));
}else if(cmd==='remember'){
 console.log(JSON.stringify(remember(args.join(' ')),null,2));
}else if(cmd==='ask'){
 console.log(JSON.stringify(ask(args.join(' ')),null,2));
}else if(cmd==='chat'){
 const rl=readline.createInterface({input:process.stdin,output:process.stdout});
 console.log('OSIRIS OFFLINE. /exit — выход, /remember текст — сохранить заметку.');
 const loop=()=>rl.question('\nТы: ',q=>{
  if(q==='/exit'){rl.close();return;}
  try{
   if(q.startsWith('/remember '))console.log('Сохранено:',remember(q.slice(10)));
   else console.log('\nOSIRIS:\n',ask(q).answer);
  }catch(e){console.error('Ошибка:',e.message);}
  loop();
 });
 loop();
}else{
 console.log('Commands: status | search <query> | remember <text> | ask <question> | chat');
}
