import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const files=[
 'tools/osiris-offline.mjs',
 'tools/osiris-ultimate.mjs',
 'tools/osiris-unified.mjs',
 'tools/osiris-background.mjs',
 'tools/osiris-dispatcher.mjs',
 'tools/osiris-quality.mjs'
];
const modules=files.map(file=>{
 if(!fs.existsSync(file))return {file,status:'missing'};
 const r=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
 return {file,status:r.status===0?'ok':'error',error:r.stderr||null};
});
const llama=spawnSync('sh',['-c','command -v llama-cli'],{encoding:'utf8'});
console.log(JSON.stringify({
 at:new Date().toISOString(),
 model:fs.existsSync('.osiris_data/models/qwen2.5-0.5b-instruct-q4_k_m.gguf'),
 modelBytes:fs.existsSync('.osiris_data/models/qwen2.5-0.5b-instruct-q4_k_m.gguf')?fs.statSync('.osiris_data/models/qwen2.5-0.5b-instruct-q4_k_m.gguf').size:0,
 llama:llama.stdout?.trim()||'check ~/bin/llama-cli',
 modules,
 memory:fs.existsSync('.osiris_data/autonomous/memory.jsonl'),
 documents:fs.existsSync('.osiris_data/document-lab/knowledge.jsonl'),
 externalAIAPI:false
},null,2));
