import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';

const ROOT=process.cwd();
const DOCS=path.join(ROOT,'.osiris_data/documents');
const DIR=path.join(ROOT,'.osiris_data/document-lab');
const LEDGER=path.join(DIR,'knowledge.jsonl');
const REPORT=path.join(DIR,'last-report.json');
fs.mkdirSync(DOCS,{recursive:true});
fs.mkdirSync(DIR,{recursive:true});

const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const read=()=>{
 if(!fs.existsSync(LEDGER))return [];
 return fs.readFileSync(LEDGER,'utf8').split('\n').filter(Boolean).flatMap(x=>{
  try{return [JSON.parse(x)]}catch{return []}
 });
};
const clean=s=>s
 .replace(/<script[\s\S]*?<\/script>/gi,' ')
 .replace(/<style[\s\S]*?<\/style>/gi,' ')
 .replace(/<[^>]+>/g,' ')
 .replace(/&nbsp;/g,' ')
 .replace(/&amp;/g,'&')
 .replace(/&quot;/g,'"')
 .replace(/&#39;/g,"'")
 .replace(/\s+/g,' ').trim();

function extract(file){
 const ext=path.extname(file).toLowerCase();
 if(['.txt','.md','.csv','.json','.xml','.html','.htm','.log'].includes(ext)){
  let s=fs.readFileSync(file,'utf8');
  return ['.html','.htm','.xml'].includes(ext)?clean(s):s;
 }
 if(ext==='.pdf'){
  if(!commandExists('pdftotext'))throw Error('Нужен poppler/pdftotext');
  const r=spawnSync('pdftotext',['-layout',file,'-'],{
   encoding:'utf8',timeout:60000,maxBuffer:15*1024*1024
  });
  if(r.status!==0)throw Error(r.stderr||'PDF extraction failed');
  return r.stdout;
 }
 if(ext==='.docx'){
  if(!commandExists('unzip'))throw Error('Нужен unzip');
  const r=spawnSync('unzip',['-p',file,'word/document.xml'],{
   encoding:'utf8',timeout:30000,maxBuffer:15*1024*1024
  });
  if(r.status!==0)throw Error('DOCX extraction failed');
  return clean(r.stdout.replace(/<\/w:p>/g,'\n').replace(/<w:tab[^>]*\/>/g,' '));
 }
 throw Error('Формат не поддерживается: '+ext);
}
function commandExists(cmd){
 const r=spawnSync('sh',['-c',`command -v ${cmd}`],{encoding:'utf8'});
 return r.status===0;
}
function chunks(text,size=1800,overlap=180){
 const out=[];
 for(let i=0;i<text.length;i+=size-overlap){
  const part=text.slice(i,i+size).trim();
  if(part.length>80)out.push(part);
 }
 return out;
}
function ingest(){
 const existing=new Set(read().map(x=>x.hash));
 const report={at:new Date().toISOString(),files:0,chunks:0,duplicates:0,errors:[],formats:{}};
 function walk(dir){
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,ent.name);
   if(ent.isSymbolicLink())continue;
   if(ent.isDirectory()){walk(file);continue;}
   if(!ent.isFile())continue;
   report.files++;
   try{
    if(fs.statSync(file).size>25*1024*1024)throw Error('Файл больше 25 MB');
    const text=extract(file).replace(/\0/g,' ').trim();
    if(text.length<80)throw Error('Недостаточно извлечённого текста');
    const digest=hash(path.relative(DOCS,file)+'\n'+text);
    if(existing.has(digest)){report.duplicates++;continue;}
    const parts=chunks(text);
    for(let i=0;i<parts.length;i++){
     fs.appendFileSync(LEDGER,JSON.stringify({
      id:crypto.randomUUID(),
      source:path.relative(DOCS,file),
      hash:digest,
      chunk:i+1,
      totalChunks:parts.length,
      text:parts[i],
      status:'candidate',
      verificationStatus:'unverified',
      importedAt:new Date().toISOString()
     })+'\n');
     report.chunks++;
    }
    existing.add(digest);
    const ext=path.extname(file).toLowerCase();
    report.formats[ext]=(report.formats[ext]||0)+1;
   }catch(e){
    report.errors.push({file:path.relative(DOCS,file),error:e.message});
   }
  }
 }
 walk(DOCS);
 fs.writeFileSync(REPORT,JSON.stringify(report,null,2));
 return report;
}
function terms(s){
 return [...new Set((s.toLowerCase().match(/[a-zа-яё0-9]{3,}/gi)||[]))];
}
function search(query){
 const all=read(),q=terms(query);
 return all.map(x=>{
  const text=x.text.toLowerCase();
  const hits=q.filter(t=>text.includes(t));
  return {source:x.source,chunk:x.chunk,score:q.length?hits.length/q.length:0,
   status:x.verificationStatus,text:x.text.slice(0,1200)};
 }).filter(x=>x.score>=0.2)
 .sort((a,b)=>b.score-a.score).slice(0,15);
}
function compare(query){
 const results=search(query);
 const positive=/\b(не|нет|never|not|false|отсутствует|невозможно)\b/i;
 const negative=/\b(всегда|все|always|true|обязательно|подтверждает)\b/i;
 const signals=results.map(x=>({
  source:x.source,
  possibleNegation:positive.test(x.text),
  possibleAffirmation:negative.test(x.text),
  excerpt:x.text.slice(0,450)
 }));
 return {
  query,
  sources:results.length,
  domainsOrFiles:[...new Set(results.map(x=>x.source))],
  possibleConflict:signals.some(x=>x.possibleNegation)&&signals.some(x=>x.possibleAffirmation),
  signals,
  status:'requires_contextual_review',
  note:'Это лексические сигналы, а не доказательство противоречия или истинности.'
 };
}
function evaluate(question,answer){
 const found=search(question);
 const hasSources=/https?:\/\//i.test(answer)||/\bисточник\b|\bисточники\b/i.test(answer);
 const hasUncertainty=/возможно|неизвестно|не удалось|не подтверждено|предполож/i.test(answer);
 const metrics={
  retrievedEvidence:found.length,
  answerMentionsSources:hasSources,
  expressesUncertainty:hasUncertainty,
  answerLength:answer.length
 };
 const warnings=[];
 if(!found.length)warnings.push('Нет совпадающих материалов в локальном индексе.');
 if(!hasSources)warnings.push('В ответе не обозначены источники.');
 if(answer.length<80)warnings.push('Ответ очень короткий.');
 return {
  question,metrics,warnings,
  score:Math.max(0,Math.min(100,
   (found.length?35:0)+(hasSources?25:0)+(hasUncertainty?10:0)+
   (answer.length>=80?15:0)+(answer.length<=5000?15:0)
  )),
  status:'heuristic_evaluation_not_fact_check'
 };
}
const [cmd,...args]=process.argv.slice(2);
if(cmd==='ingest')console.log(JSON.stringify(ingest(),null,2));
else if(cmd==='search')console.log(JSON.stringify(search(args.join(' ')),null,2));
else if(cmd==='compare')console.log(JSON.stringify(compare(args.join(' ')),null,2));
else if(cmd==='evaluate'){
 const sep=args.indexOf('--');
 if(sep<1||sep===args.length-1)throw Error('evaluate "вопрос" -- "ответ"');
 console.log(JSON.stringify(evaluate(args.slice(0,sep).join(' '),args.slice(sep+1).join(' ')),null,2));
}else if(cmd==='status'){
 console.log(JSON.stringify({
  records:read().length,
  ledger:LEDGER,
  report:fs.existsSync(REPORT)?JSON.parse(fs.readFileSync(REPORT,'utf8')):null
 },null,2));
}else{
 console.log('Commands: ingest | search <query> | compare <claim> | evaluate <question> -- <answer> | status');
}
