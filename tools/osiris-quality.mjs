import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';

const ROOT=process.cwd();
const DIR=path.join(ROOT,'.osiris_data/quality');
const TESTS=path.join(DIR,'tests.json');
const REPORT=path.join(DIR,'last-report.json');
const PROPOSALS=path.join(DIR,'proposals.json');
const PATCHES=path.join(DIR,'patches');
const BACKUPS=path.join(DIR,'backups');

for(const d of [DIR,PATCHES,BACKUPS])fs.mkdirSync(d,{recursive:true});

const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}};
const write=(f,v)=>{
 const tmp=f+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(v,null,2));
 fs.renameSync(tmp,f);
};
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');

function addTest(name,question,expected=[]){
 const tests=read(TESTS,[]);
 tests.push({
  id:crypto.randomUUID(),name,question,expected,
  createdAt:new Date().toISOString()
 });
 write(TESTS,tests);
 return tests.at(-1);
}

function checkAnswer(answer,expected){
 const missing=expected.filter(x=>!answer.toLowerCase().includes(x.toLowerCase()));
 return {
  passed:missing.length===0,
  missing,
  answerLength:answer.length
 };
}

function runTests(){
 const tests=read(TESTS,[]);
 const results=[];
 for(const test of tests){
  const r=spawnSync(process.execPath,[
   'tools/osiris-autonomous.mjs','search',test.question
  ],{cwd:ROOT,encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
  const output=r.stdout||'';
  const check=checkAnswer(output,test.expected);
  results.push({
   id:test.id,name:test.name,
   passed:r.status===0&&check.passed,
   exitCode:r.status,
   ...check
  });
 }
 const report={
  at:new Date().toISOString(),
  total:results.length,
  passed:results.filter(x=>x.passed).length,
  failed:results.filter(x=>!x.passed).length,
  results
 };
 write(REPORT,report);
 return report;
}

function propose(){
 const report=read(REPORT,null);
 const proposals=read(PROPOSALS,[]);
 if(!report)throw Error('Сначала запусти тесты');
 const failures=report.results.filter(x=>!x.passed);
 const proposal={
  id:crypto.randomUUID(),
  createdAt:new Date().toISOString(),
  sourceReport:REPORT,
  findings:failures.map(x=>({
   test:x.name,
   missingExpectedTerms:x.missing
  })),
  recommendations:failures.length
   ?['Проверить индекс документов и памяти','Добавить релевантные источники','Повторить регрессионные тесты']
   :['Добавить тесты на новые сценарии','Проверить качество ответов на независимых примерах'],
  status:'proposal_requires_review',
  automaticChanges:false
 };
 proposals.push(proposal);
 write(PROPOSALS,proposals);
 return proposal;
}

function stagePatch(file,content){
 const normalized=path.posix.normalize(file.replaceAll('\\','/'));
 if(!normalized.startsWith('tools/')||!normalized.endsWith('.mjs')||
    normalized.includes('..')){
  throw Error('Разрешены только файлы tools/*.mjs');
 }
 if(!content||content.length>500000)throw Error('Некорректный размер патча');
 const id=crypto.randomUUID();
 const temp=path.join(PATCHES,id+'.mjs');
 fs.writeFileSync(temp,content);
 const check=spawnSync(process.execPath,['--check',temp],{
  encoding:'utf8',timeout:30000
 });
 if(check.status!==0){
  fs.unlinkSync(temp);
  throw Error('Syntax check failed: '+check.stderr);
 }
 const manifest={
  id,file:normalized,stagedFile:temp,
  sha256:hash(content),
  stagedAt:new Date().toISOString(),
  syntax:'passed',
  status:'staged_requires_explicit_approval'
 };
 write(path.join(PATCHES,id+'.json'),manifest);
 return manifest;
}

function applyPatch(id){
 const manifestFile=path.join(PATCHES,id+'.json');
 const m=read(manifestFile,null);
 if(!m)throw Error('Патч не найден');
 if(m.status!=='staged_requires_explicit_approval')throw Error('Недопустимый статус');
 const source=path.join(ROOT,m.file);
 const content=fs.readFileSync(m.stagedFile,'utf8');
 if(hash(content)!==m.sha256)throw Error('Хеш патча изменился');
 const check=spawnSync(process.execPath,['--check',m.stagedFile],{encoding:'utf8'});
 if(check.status!==0)throw Error('Syntax check failed');
 if(fs.existsSync(source)){
  const backup=path.join(BACKUPS,id+'.backup');
  fs.copyFileSync(source,backup);
  m.backup=backup;
 }else{
  m.wasNewFile=true;
 }
 fs.mkdirSync(path.dirname(source),{recursive:true});
 fs.writeFileSync(source,content);
 m.status='applied';
 m.appliedAt=new Date().toISOString();
 write(manifestFile,m);
 return m;
}

function rollback(id){
 const manifestFile=path.join(PATCHES,id+'.json');
 const m=read(manifestFile,null);
 if(!m||m.status!=='applied')throw Error('Нет применённого патча');
 const target=path.join(ROOT,m.file);
 if(m.wasNewFile)fs.rmSync(target,{force:true});
 else fs.copyFileSync(m.backup,target);
 m.status='rolled_back';
 m.rolledBackAt=new Date().toISOString();
 write(manifestFile,m);
 return m;
}

const [cmd,...args]=process.argv.slice(2);
if(cmd==='add-test'){
 const [name,question,...expected]=args;
 if(!name||!question)throw Error('add-test "название" "запрос" [ожидаемые слова...]');
 console.log(addTest(name,question,expected));
}else if(cmd==='run'){
 console.log(JSON.stringify(runTests(),null,2));
}else if(cmd==='propose'){
 console.log(JSON.stringify(propose(),null,2));
}else if(cmd==='stage'){
 const [file,source]=args;
 if(!file||!source)throw Error('stage <tools/file.mjs> <content-file>');
 console.log(JSON.stringify(stagePatch(file,fs.readFileSync(source,'utf8')),null,2));
}else if(cmd==='apply'){
 if(args[1]!=='--approve')throw Error('Для применения требуется явный флаг --approve');
 console.log(JSON.stringify(applyPatch(args[0]),null,2));
}else if(cmd==='rollback'){
 console.log(JSON.stringify(rollback(args[0]),null,2));
}else if(cmd==='status'){
 console.log(JSON.stringify({
  tests:read(TESTS,[]).length,
  report:read(REPORT,null),
  proposals:read(PROPOSALS,[]).length
 },null,2));
}else{
 console.log('Commands: add-test | run | propose | stage | apply <id> --approve | rollback <id> | status');
}
