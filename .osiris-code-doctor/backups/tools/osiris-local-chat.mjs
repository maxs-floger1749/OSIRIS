import {spawnSync} from 'node:child_process';
import fs from 'node:fs';

const model='.osiris_data/models/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const prompt=process.argv.slice(2).join(' ').trim();

if(!fs.existsSync(model)){
  console.error('Локальная модель не найдена.');
  process.exit(1);
}
if(!prompt){
  console.log('Использование: node tools/osiris-local-chat.mjs "Твой вопрос"');
  process.exit(1);
}

const candidates=[
  process.env.OSIRIS_LLAMA,
  'llama-cli',
  `${process.env.HOME}/llama.cpp/build/bin/llama-cli`
].filter(Boolean);

let binary=candidates.find(x=>x.includes('/')?fs.existsSync(x):true);
if(!binary)throw Error('llama-cli не найден');

const result=spawnSync(binary,[
  '-m',model,
  '-p',`Ты локальный помощник OSIRIS. Отвечай на русском, честно и точно.\n\nПользователь: ${prompt}\nАссистент:`,
  '-n','256',
  '-c','2048',
  '-t','4',
  '--temp','0.7',
  '--no-display-prompt'
],{stdio:'inherit',timeout:180000});

if(result.error)throw result.error;
process.exit(result.status??1);
