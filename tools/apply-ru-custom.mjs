import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function patchFile(relPath, transform) {
  const fullPath = path.join(root, relPath);
  if (!fs.existsSync(fullPath)) {
    console.log(`[SKIP] ${relPath} not found`);
    return;
  }
  const bakPath = `${fullPath}.bak_ru`;
  if (!fs.existsSync(bakPath)) {
    fs.copyFileSync(fullPath, bakPath);
  }
  const before = fs.readFileSync(bakPath, 'utf8');
  const after = transform(before);
  if (after !== before) {
    fs.writeFileSync(fullPath, after, 'utf8');
    console.log(`[OK] Updated ${relPath}`);
  } else {
    console.log(`[NOCHANGE] ${relPath}`);
  }
}

// 1. layout.tsx: Russian metadata and lang="ru"
patchFile('src/app/layout.tsx', (s) => {
  return s
    .replace(/lang="en"/g, 'lang="ru"')
    .replace(/const SITE_TITLE = "[^"]+";/, 'const SITE_TITLE = "OSIRIS — Панель разведки и автономный ассистент";')
    .replace(/const SITE_DESCRIPTION = "[^"]+";/, 'const SITE_DESCRIPTION = "Локальная платформа OSINT, мониторинга и автономного ИИ-ассистента на русском языке.";')
    .replace(/template: "%s \| OSIRIS Intelligence"/, 'template: "%s | OSIRIS"')
    .replace(/<html(\s|>)/, (m) => (s.includes('lang="') ? m : `<html lang="ru"${m.slice(5)}`));
});

// 2. LayerPanel.tsx: enlarge left dashboard rail & popover panel
patchFile('src/components/LayerPanel.tsx', (s) => {
  return s
    .replace(/w-\[48px\]/g, 'w-[60px]')
    .replace(/left-\[52px\]/g, 'left-[64px]')
    .replace(/min-w-\[220px\]/g, 'min-w-[276px]')
    .replace(/text-\[9px\]/g, 'text-[10px]')
    .replace(/title="Layers"/g, 'title="Слои"')
    .replace(/>LAYERS</g, '>СЛОИ<')
    .replace(/>STATS</g, '>СТАТИСТИКА<')
    .replace(/>ACTIVE</g, '>АКТИВНЫЕ<')
    .replace(/>ALL OFF</g, '>ВЫКЛЮЧИТЬ ВСЕ<');
});

// 3. page.tsx: custom logo, enlarged panels, Russian labels
patchFile('src/app/page.tsx', (s) => {
  let out = s;

  // Replace the header SVG logo (viewBox="0 0 650 500") with the custom generated image
  out = out.replace(
    /<svg[^>]*viewBox="0 0 650 500"[^>]*>[\s\S]*?<\/svg>/,
    `<img src="/osiris-logo.jpg" alt="OSIRIS" className="w-10 h-10 md:w-12 md:h-12 shrink-0 rounded-full object-cover border border-cyan-400/50 shadow-[0_0_16px_rgba(0,229,255,0.45)]" />`
  );

  // Enlarge main panels & header title slightly
  out = out
    .replace(/w-\[min\(92vw,384px\)\]/g, 'w-[min(95vw,440px)]')
    .replace(/w-\[min\(92vw,290px\)\]/g, 'w-[min(94vw,330px)]')
    .replace(/w-\[380px\]/g, 'w-[440px]')
    .replace(/w-\[412px\]/g, 'w-[470px]')
    .replace(/w-\[340px\]/g, 'w-[400px]')
    .replace(/className="relative w-8 h-8 rounded-full/g, 'className="relative w-10 h-10 rounded-full')
    .replace(/text-lg md:text-xl font-bold tracking-\[0\.4em\]/g, 'text-xl md:text-2xl font-bold tracking-[0.35em]');

  // Russian labels in page.tsx
  const replacements = [
    ["'LAYERS & STATS'", "'СЛОИ И СТАТИСТИКА'"],
    ["'MARKETS & INTEL'", "'РЫНКИ И СВОДКИ'"],
    ["'INTEL FEED'", "'ЛЕНТА ДАННЫХ'"],
    ["'OSIRIS RECON'", "'OSIRIS РАЗВЕДКА'"],
    ["'WORLD REMOTE'", "'ПУЛЬТ МИРА'"],
    ["'SEARCH'", "'ПОИСК'"],
    ["'HOVER MAP'", "'НАВЕДИ НА КАРТУ'"],
    ['title="OSINT Recon — IP lookup, network sweep, geolocation"', 'title="OSINT Разведка — проверка IP, сети и геолокации"'],
    ['aria-label="OSINT Recon"', 'aria-label="OSINT Разведка"'],
    ['title="Markets"', 'title="Рынки"'],
    ['aria-label="Markets"', 'aria-label="Рынки"'],
    ['title="Live Alerts"', 'title="Оповещения"'],
    ['aria-label="Live Alerts"', 'aria-label="Оповещения"'],
    ['title="Intel Feed"', 'title="Лента данных"'],
    ['aria-label="Intel Feed"', 'aria-label="Лента данных"'],
  ];
  for (const [from, to] of replacements) {
    out = out.split(from).join(to);
  }
  return out;
});

// 4. Common UI labels in key panels
patchFile('src/components/MarketsPanel.tsx', (s) => {
  return s.replace(/OSIRIS MARKETS/g, 'OSIRIS РЫНКИ');
});

patchFile('src/components/AiOverview.tsx', (s) => {
  return s
    .replace(/'OSIRIS ANALYST'/g, "'OSIRIS АНАЛИТИК'")
    .replace(/\`OSIRIS \$\{result\.generatedBy === 'gemini' \? 'AI' : 'ANALYST'\}\`/g, "`OSIRIS ${result.generatedBy === 'gemini' ? 'ИИ' : 'АНАЛИТИК'}`");
});

console.log('\nDone! Restart the dev server to see changes.');
