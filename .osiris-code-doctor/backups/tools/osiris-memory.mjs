import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir='.osiris_data/evolution';
fs.mkdirSync(dir,{recursive:true});
const file=path.join(dir,'memory.jsonl');
const [cmd,...args]=process.argv.slice(2);
const text=args.join(' ').trim();

function read(){
  if(!fs.existsSync(file))return [];
  return fs.readFileSync(file,'utf8').split('\n').filter(Boolean).flatMap(x=>{
    try{return [JSON.parse(x)]}catch{return []}
  });
}
if(cmd==='add'){
  if(!text)throw Error('Укажи текст');
  const item={
    id:crypto.randomUUID(),text,
    createdAt:new Date().toISOString(),
    status:'candidate'
  };
  fs.appendFileSync(file,JSON.stringify(item)+'\n');
  console.log(JSON.stringify(item,null,2));
}else if(cmd==='search'){
  const q=text.toLowerCase();
  console.log(JSON.stringify(read().filter(x=>x.text.toLowerCase().includes(q)),null,2));
}else{
  console.log(JSON.stringify({records:read().length,file},null,2));
}
