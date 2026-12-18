import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = process.cwd();
const dir = path.join(root,'.osiris_data');
const ledger = path.join(dir,'research-evidence.jsonl');
const query = process.argv.slice(2).join(' ').trim();

if (!query) {
  console.log('Использование: node tools/osiris-research.mjs "тема исследования"');
  process.exit(1);
}

const headers = {'User-Agent':'OSIRIS-Research/1.0 (educational research)'};
const timeout = 12000;

async function get(url) {
  const c = new AbortController();
  const t = setTimeout(()=>c.abort(),timeout);
  try {
    const r = await fetch(url,{headers,signal:c.signal,redirect:'follow'});
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(t); }
}

function clean(s) {
  return s.replace(/<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<style[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ')
    .replace(/&amp;/g,'&').replace(/&quot;/g,'"')
    .replace(/&#39;|&apos;/g,"'")
    .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n))
    .replace(/\s+/g,' ').trim();
}

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./,''); }
  catch { return ''; }
}

async function searchWeb(q) {
  const html = await get('https://html.duckduckgo.com/html/?q='+encodeURIComponent(q));
  const out = [];
  const re = /class="result__a" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(re)) {
    let url = m[1].replace(/&amp;/g,'&');
    try {
      if (url.includes('uddg=')) url = new URL(url,'https://duckduckgo.com').searchParams.get('uddg');
      const u = new URL(url);
      if (u.protocol !== 'https:') continue;
      if (/duckduckgo\.com$/.test(u.hostname)) continue;
      out.push({title:clean(m[2]),url:u.href,domain:domain(u.href)});
    } catch {}
    if (out.length >= 8) break;
  }
  return out;
}

async function searchWiki(q) {
  const url='https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch='+
    encodeURIComponent(q)+'&format=json&utf8=1';
  const data=JSON.parse(await get(url));
  return (data.query?.search||[]).slice(0,5).map(x=>({
    title:x.title,
    url:'https://en.wikipedia.org/wiki/'+encodeURIComponent(x.title.replace(/ /g,'_')),
    domain:'wikipedia.org'
  }));
}

async function main() {
  console.log('OSIRIS RESEARCH:',query);
  const results=await Promise.allSettled([searchWeb(query),searchWiki(query)]);
  const found=results.flatMap(x=>x.status==='fulfilled'?x.value:[]);
  const unique=[...new Map(found.map(x=>[x.url,x])).values()];
  console.log('Найдено ссылок:',unique.length);

  const existing=new Set();
  if(fs.existsSync(ledger)) {
    for(const line of fs.readFileSync(ledger,'utf8').split('\n')) {
      try { existing.add(JSON.parse(line).url); } catch {}
    }
  }

  const records=[];
  for(const item of unique) {
    if(existing.has(item.url)) continue;
    try {
      const html=await get(item.url);
      const text=clean(html).slice(0,12000);
      if(text.length<200) continue;
      records.push({
        id:crypto.createHash('sha256').update(item.url).digest('hex').slice(0,20),
        collectedAt:new Date().toISOString(),
        query,title:item.title,url:item.url,domain:item.domain,
        excerpt:text.slice(0,5000),
        contentHash:crypto.createHash('sha256').update(text).digest('hex'),
        status:'candidate',
        verificationStatus:'unverified',
        verificationNote:'Сбор источника не является проверкой истинности утверждений.'
      });
      console.log('[SOURCE]',item.domain,item.title.slice(0,90));
    } catch(e) {
      console.log('[SKIP]',item.domain,e.message);
    }
  }

  if(records.length) fs.appendFileSync(ledger,records.map(x=>JSON.stringify(x)).join('\n')+'\n');
  const report={
    at:new Date().toISOString(),query,
    discovered:unique.length,collected:records.length,
    distinctDomains:[...new Set(records.map(x=>x.domain))],
    ledger:'research-evidence.jsonl',
    verified:0,
    status:'collection_complete_verification_required'
  };
  fs.writeFileSync(path.join(dir,'research-last-report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
main().catch(e=>{console.error('RESEARCH ERROR:',e.message);process.exitCode=1;});
