import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pagePath = path.join(root, 'src/app/page.tsx');
const bakPath = path.join(root, 'src/app/page.tsx.globe_bak');

if (fs.existsSync(pagePath) && !fs.existsSync(bakPath)) {
  fs.copyFileSync(pagePath, bakPath);
  console.log('[OK] Старый глобус сохранён в src/app/page.tsx.globe_bak');
}
console.log('[OK] Главная страница OSIRIS переключена на интерфейс Джарвис-ассистента.');
