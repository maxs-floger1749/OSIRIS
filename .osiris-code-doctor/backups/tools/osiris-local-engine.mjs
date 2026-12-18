import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import MiniSearch from 'minisearch';
import Database from 'better-sqlite3';

const ROOT=process.cwd();
const DIR=path.join(ROOT,'.osiris_data/local-engine');
fs.mkdirSync(DIR,{recursive:true});

const db=new Database(path.join(DIR,'osiris.db'));
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS knowledge(
 id TEXT PRIMARY KEY,
 text TEXT NOT NULL,
 source TEXT,
 hash TEXT UNIQUE,
 status TEXT DEFAULT 'candidate',
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks(
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL,
 status TEXT DEFAULT 'pending',
 created_at TEXT NOT NULL,
 finished_at TEXT
);
CREATE TABLE IF NOT EXISTS events(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 type TEXT NOT NULL,
 data TEXT,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_knowledge_status ON knowledge(status);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
`);

const insert=db.prepare(`
INSERT OR IGNORE INTO knowledge(id,text,source,hash,status,created_at)
VALUES(?,?,?,?,?,?)
`);
const event=db.prepare(`
INSERT INTO events(type,data,created_at) VALUES(?,?,?)
`);

function add(text,source='manual',status='candidate'){
 const hash=crypto.createHash('sha256').update(text).digest('hex');
 const id=crypto.randomUUID();
 const result=insert.run(id,text,source,hash,status,new Date().toISOString());
 event.run('knowledge.added',JSON.stringify({id,source,status}),new Date().toISOString());
 return {id,inserted:result.changes===1,status};
}

function importJSONL(file){
 if(!fs.existsSync(file))return 0;
 let count=0;
 for(const line of fs.readFileSync(file,'utf8').split('\n')){
  try{
   const r=JSON.parse(line);
   const text=[r.title,r.query,r.claim,r.excerpt].filter(Boolean).join('\n');
   if(text.length>20 && add(text,r.url||r.source||file).inserted)count++;
  }catch{}
 }
 return count;
}

function search(query){
 const rows=db.prepare('SELECT id,text,source,status FROM knowledge').all();
 const index=new MiniSearch({
  fields:['text','source'],storeFields:['id','text','source','status'],
  searchOptions:{fuzzy:0.2,prefix:true}
 });
 index.addAll(rows);
 return index.search(query).slice(0,20);
}

function createTask(title){
 const id=crypto.randomUUID();
 db.prepare('INSERT INTO tasks(id,title,created_at) VALUES(?,?,?)')
 .run(id,title,new Date().toISOString());
 event.run('task.created',JSON.stringify({id,title}),new Date().toISOString());
 return {id,title,status:'pending'};
}

function status(){
 return {
  database:'SQLite',
  knowledge:db.prepare('SELECT COUNT(*) n FROM knowledge').get().n,
  candidates:db.prepare("SELECT COUNT(*) n FROM knowledge WHERE status='candidate'").get().n,
  tasks:db.prepare('SELECT COUNT(*) n FROM tasks').get().n,
  pendingTasks:db.prepare("SELECT COUNT(*) n FROM tasks WHERE status='pending'").get().n,
  events:db.prepare('SELECT COUNT(*) n FROM events').get().n,
  externalAI:false,
  externalAPI:false
 };
}

const [cmd,...args]=process.argv.slice(2);

if(cmd==='import'){
 const files=[
  '.osiris_data/research-evidence.jsonl',
  '.osiris_data/claims-review.jsonl'
 ];
 let count=0;
 for(const f of files)count+=importJSONL(f);
 console.log({imported:count,...status()});
}else if(cmd==='add'){
 console.log(add(args.join(' ')));
}else if(cmd==='search'){
 console.log(JSON.stringify(search(args.join(' ')),null,2));
}else if(cmd==='task'){
 console.log(createTask(args.join(' ')));
}else if(cmd==='status'){
 console.log(JSON.stringify(status(),null,2));
}else if(cmd==='integrity'){
 console.log(db.pragma('integrity_check'));
}else{
 console.log('Commands: import | add <text> | search <query> | task <title> | status | integrity');
}
