import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import {spawnSync} from 'node:child_process';

const ROOT=process.cwd();
const DATA=path.join(ROOT,'.osiris_data/autonomous');
const DOCS=path.join(ROOT,'.osiris_data/documents');
fs.mkdirSync(DATA,{recursive:true});
fs.mkdirSync(DOCS,{recursive:true});

const MEMORY=path.join(DATA,'memory.jsonl');
const INDEX=path.join(DATA,'documents.jsonl');
const TASKS=path.join(DATA,'tasks.jsonl');
const HISTORY=path.join(DATA,'history.jsonl');
const MODEL=path.join(ROOT,'.osiris_data/models/qwen2.5-0.5b-instruct-q4_k_m.gguf');

const candidates=[
 process.env.OSIRIS_LLAMA,
 'llama-cli',
 path.join(process.env.HOME||'','llama.cpp/build/bin/llama-cli')
].filter(Boolean);

function findLlama(){
 for(const x of candidates){
  const r=spawnSync(x,['--version'],{encoding:'utf8',timeout:10000});
  if(!r.error && r.status===0)return x;
 }
 return null;
}
const LLAMA=findLlama();

function append(file,obj){
 fs.appendFileSync(file,JSON.stringify(obj)+'\n');
}
function read(file){
 if(!fs.existsSync(file))return [];
 return fs.readFileSync(file,'utf8').split('\n').filter(Boolean).flatMap(x=>{
  try{return [JSON.parse(x)]}catch{return []}
 });
}
function tokens(s){
 return [...new Set((s.toLowerCase().match(/[a-zа-яё0-9]{3,}/gi)||[]))];
}
function search(query,files=[MEMORY,INDEX]){
 const terms=tokens(query);
 if(!terms.length)return [];
 const results=[];
 for(const file of files){
  for(const item of read(file)){
   const text=(item.text||item.content||'').slice(0,20000);
   const hay=(text+' '+(item.name||'')).toLowerCase();
   const hits=terms.filter(t=>hay.includes(t)).length;
   if(hits)results.push({
    score:hits/terms.length,
    source:item.name||item.source||file,
    text:text.slice(0,1800)
   });
  }
 }
 return results.sort((a,b)=>b.score-a.score).slice(0,8);
}
function remember(text){
 const item={
  id:crypto.randomUUID(),text,
  createdAt:new Date().toISOString(),
  status:'candidate'
 };
 append(MEMORY,item);
 return item;
}
function indexDocuments(){
 let count=0,skipped=0;
 const allowed=new Set(['.txt','.md','.json','.csv','.html','.htm','.xml','.log']);
 function walk(dir){
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,ent.name);
   if(ent.isSymbolicLink())continue;
   if(ent.isDirectory()){walk(file);continue;}
   if(!ent.isFile())continue;
   const ext=path.extname(file).toLowerCase();
   if(!allowed.has(ext)){skipped++;continue;}
   const stat=fs.statSync(file);
   if(stat.size>2*1024*1024){skipped++;continue;}
   let text=fs.readFileSync(file,'utf8');
   if(ext==='.html'||ext==='.htm')text=text.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ');
   text=text.replace(/\s+/g,' ').trim();
   if(!text)continue;
   const hash=crypto.createHash('sha256').update(file+text).digest('hex');
   if(read(INDEX).some(x=>x.hash===hash))continue;
   append(INDEX,{
    hash,name:path.relative(DOCS,file),text:text.slice(0,20000),
    indexedAt:new Date().toISOString()
   });
   count++;
  }
 }
 walk(DOCS);
 return {indexed:count,skipped};
}
function runTask(action,payload){
 if(action==='SEARCH'){
  const results=search(payload);
  return {action,results};
 }
 if(action==='REMEMBER'){
  if(!payload.trim())return {error:'Пустая запись'};
  return {action,stored:remember(payload)};
 }
 if(action==='INDEX'){
  return {action,...indexDocuments()};
 }
 if(action==='STATUS')return status();
 return {error:'Действие не разрешено'};
}
function status(){
 return {
  localModelAvailable:!!LLAMA && fs.existsSync(MODEL),
  llama:LLAMA||null,
  memoryRecords:read(MEMORY).length,
  indexedDocuments:read(INDEX).length,
  tasks:read(TASKS).length,
  model:MODEL,
  documentsDirectory:DOCS,
  externalAI:false,
  externalAPI:false
 };
}
function ask(prompt,context=''){
 if(!LLAMA||!fs.existsSync(MODEL)){
  return 'Локальная модель не найдена или llama-cli недоступен. Установи llama.cpp и GGUF-модель. Поиск по памяти и документам доступен без модели.';
 }
 const input=[
  'Ты OSIRIS — локальный ИИ-помощник. Отвечай на русском.',
  'Используй предоставленный контекст. Не выдумывай факты.',
  'Не утверждай, что выполнил действие, если оно не было выполнено.',
  'Контекст:',
  context.slice(0,10000),
  'Запрос пользователя:',
  prompt,
  'Ответ:'
 ].join('\n\n');
 const r=spawnSync(LLAMA,[
  '-m',MODEL,'-c','4096','-t','4','-n','384',
  '--temp','0.5','--no-display-prompt','-p',input
 ],{encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024});
 if(r.error)return 'Ошибка локальной модели: '+r.error.message;
 if(r.status!==0)return 'Локальная модель завершилась с ошибкой: '+(r.stderr||'');
 return (r.stdout||'').trim()||'Модель не вернула ответ.';
}
function makePlan(goal){
 const context=search(goal).map(x=>x.text).join('\n');
 const prompt=`Составь короткий план. Используй только следующие действия:
ACTION: SEARCH <запрос>
ACTION: REMEMBER <заметка>
ACTION: INDEX
Не создавай другие команды. Цель: ${goal}
Выводи по одному ACTION на строку.`;
 return ask(prompt,context);
}
function executePlan(plan){
 const results=[];
 for(const line of plan.split('\n')){
  const m=line.trim().match(/^ACTION:\s*(SEARCH|REMEMBER|INDEX)\s*(.*)$/i);
  if(!m)continue;
  const action=m[1].toUpperCase();
  const payload=m[2].trim();
  const result=runTask(action,payload);
  append(TASKS,{
   id:crypto.randomUUID(),action,payload,
   result,finishedAt:new Date().toISOString(),
   status:result.error?'failed':'completed'
  });
  results.push(result);
 }
 return results;
}
function log(role,text){
 append(HISTORY,{role,text,at:new Date().toISOString()});
}
async function chat(){
 const rl=readline.createInterface({input:process.stdin,output:process.stdout});
 const askLine=q=>new Promise(resolve=>rl.question(q,resolve));
 console.log('\nOSIRIS LOCAL AUTONOMOUS');
 console.log('Команды: /index /search текст /remember текст /plan цель /run /status /exit');
 console.log('Документы помещай в .osiris_data/documents\n');
 let lastPlan='';
 while(true){
  const input=(await askLine('Ты > ')).trim();
  if(!input)continue;
  if(input==='/exit')break;
  try{
   if(input==='/status'){
    console.log(JSON.stringify(status(),null,2));continue;
   }
   if(input==='/index'){
    console.log(indexDocuments());continue;
   }
   if(input.startsWith('/search ')){
    console.log(JSON.stringify(search(input.slice(8)),null,2));continue;
   }
   if(input.startsWith('/remember ')){
    console.log(remember(input.slice(10)));continue;
   }
   if(input.startsWith('/plan ')){
    lastPlan=makePlan(input.slice(6));
    console.log('\nПЛАН:\n'+lastPlan);
    console.log('\nДля выполнения введи /run');
    continue;
   }
   if(input==='/run'){
    if(!lastPlan){console.log('Сначала создай план через /plan');continue;}
    console.log(JSON.stringify(executePlan(lastPlan),null,2));
    lastPlan='';continue;
   }
   const context=search(input).map(x=>
    `[${x.source}]\n${x.text}`
   ).join('\n\n');
   const answer=ask(input,context);
   console.log('\nOSIRIS > '+answer+'\n');
   log('user',input);log('assistant',answer);
  }catch(e){console.error('Ошибка:',e.message);}
 }
 rl.close();
}
const [cmd,...args]=process.argv.slice(2);
if(cmd==='chat')await chat();
else if(cmd==='index')console.log(indexDocuments());
else if(cmd==='search')console.log(JSON.stringify(search(args.join(' ')),null,2));
else if(cmd==='plan'){
 const plan=makePlan(args.join(' '));
 console.log(plan);
}
else if(cmd==='status')console.log(JSON.stringify(status(),null,2));
else if(cmd==='selftest'){
 const r=remember('OSIRIS local engine self-test');
 const s=search('local engine self-test');
 if(!r.id||!s.length)throw Error('Self-test failed');
 console.log({ok:true,status:status()});
}
else console.log('Commands: chat | index | search <query> | plan <goal> | status | selftest');
