import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir=path.join(process.cwd(),'.osiris_data');
const ledger=path.join(dir,'research-evidence.jsonl');
const claimsFile=path.join(dir,'claims-review.jsonl');
const reportFile=path.join(dir,'verification-last-report.json');
const claim=process.argv.slice(2).join(' ').trim();

if(!claim){
  console.log('Использование: node tools/osiris-verify.mjs "утверждение для проверки"');
  process.exit(1);
}

const tokenize=s=>(s.toLowerCase().match(/[a-zа-яё]{3,}/gi)||[]);
const terms=[...new Set(tokenize(claim))];
const stop=new Set(['это','как','что','для','при','или','его','она','они','the','and','for','with','that','from','this']);
const keywords=terms.filter(x=>!stop.has(x));

if(!fs.existsSync(ledger)){
  console.log('Нет базы источников. Сначала запусти osiris-research.mjs');
  process.exit(1);
}

const records=fs.readFileSync(ledger,'utf8').split('\n').filter(Boolean).flatMap(line=>{
  try{return [JSON.parse(line)]}catch{return []}
});

const matches=records.map(r=>{
  const text=(r.title+' '+r.excerpt).toLowerCase();
  const found=keywords.filter(k=>text.includes(k));
  const score=keywords.length?found.length/keywords.length:0;
  const sentences=(r.excerpt||'').split(/(?<=[.!?])\s+/);
  const fragments=sentences.map(s=>({
    text:s.slice(0,700),
    hits:keywords.filter(k=>s.toLowerCase().includes(k)).length
  })).filter(x=>x.hits>=Math.min(2,Math.max(1,keywords.length)))
    .sort((a,b)=>b.hits-a.hits).slice(0,3);

  return {...r,matchScore:Number(score.toFixed(3)),matchedTerms:found,fragments};
}).filter(x=>x.matchScore>=0.15)
  .sort((a,b)=>b.matchScore-a.matchScore);

const domains=[...new Set(matches.map(x=>x.domain).filter(Boolean))];
const result={
  id:crypto.createHash('sha256').update(claim+Date.now()).digest('hex').slice(0,20),
  createdAt:new Date().toISOString(),
  claim,
  status:'requires_human_review',
  verificationStatus:'unverified',
  sourceCount:matches.length,
  independentDomains:domains,
  evidence:matches.slice(0,15).map(x=>({
    title:x.title,url:x.url,domain:x.domain,
    matchScore:x.matchScore,
    matchedTerms:x.matchedTerms,
    fragments:x.fragments
  })),
  warning:'Совпадение слов не доказывает истинность. Фрагменты требуют проверки контекста и первоисточника.'
};

fs.appendFileSync(claimsFile,JSON.stringify(result)+'\n');
fs.writeFileSync(reportFile,JSON.stringify(result,null,2));

console.log(JSON.stringify({
  claim,status:result.status,
  sources:result.sourceCount,
  independentDomains:domains,
  evidence:result.evidence.map(x=>({
    domain:x.domain,score:x.matchScore,
    title:x.title,url:x.url,
    fragments:x.fragments.map(f=>f.text)
  })),
  report:reportFile
},null,2));
