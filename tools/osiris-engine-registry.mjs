import fs from 'node:fs';
import path from 'node:path';

const packages = [
  '@langchain/core',
  '@modelcontextprotocol/sdk',
  'zod',
  'sql.js',
  'cheerio',
  'fuse.js',
  'p-queue',
  'pino',
  'ajv',
  'jsonrepair',
  'node-cron',
  'ws',
  'fast-xml-parser',
  'rss-parser',
  'diff',
  'nanoid'
];

const engines = [
  {name:'Agent orchestration',package:'@langchain/core',role:'Основа цепочек и агентных процессов'},
  {name:'MCP tools',package:'@modelcontextprotocol/sdk',role:'Подключение внешних инструментов'},
  {name:'Knowledge database',package:'sql.js',role:'Локальное SQL-хранилище'},
  {name:'Semantic-ready search',package:'fuse.js',role:'Нечёткий поиск по знаниям'},
  {name:'Web extraction',package:'cheerio',role:'Извлечение содержимого страниц'},
  {name:'Task queue',package:'p-queue',role:'Очереди и ограничение параллелизма'},
  {name:'Structured validation',package:'ajv',role:'Проверка JSON-структур'},
  {name:'JSON repair',package:'jsonrepair',role:'Восстановление некорректного JSON'},
  {name:'Scheduler',package:'node-cron',role:'Планирование задач'},
  {name:'Realtime transport',package:'ws',role:'WebSocket-соединения'},
  {name:'RSS research',package:'rss-parser',role:'Сбор новостных лент'},
  {name:'XML parser',package:'fast-xml-parser',role:'Обработка XML'},
  {name:'Logging',package:'pino',role:'Журналы и диагностика'},
  {name:'Validation schemas',package:'zod',role:'Типизация и проверка входных данных'},
  {name:'Diff engine',package:'diff',role:'Сравнение версий и патчей'}
];

const status = packages.map(name => {
  try {
    import.meta.resolve(name);
    return {package:name,installed:true};
  } catch {
    return {package:name,installed:false};
  }
});

const report = {
  generatedAt:new Date().toISOString(),
  engines,
  packages:status,
  installed:status.filter(x=>x.installed).length,
  missing:status.filter(x=>!x.installed).map(x=>x.package),
  limitations:[
    'Установка библиотек не означает автоматическую интеграцию в Core.',
    'Локальная LLM и обучение весов отдельно не установлены.',
    'Существующие данные и production-код этим реестром не изменяются.'
  ]
};

fs.mkdirSync('.osiris_data',{recursive:true});
fs.writeFileSync(
  '.osiris_data/engine-registry.json',
  JSON.stringify(report,null,2)
);
console.log(JSON.stringify(report,null,2));
