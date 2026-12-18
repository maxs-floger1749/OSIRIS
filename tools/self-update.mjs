import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const REPORT = path.join(ROOT, '.osiris_data', 'last-update-report.json');
const BRANCH = (process.env.GITHUB_BRANCH || 'main').trim();

function sh(cmd) {
  return execSync(cmd, { cwd: ROOT, stdio: 'pipe', encoding: 'utf8', timeout: 60000 }).trim();
}

function saveReport(data) {
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, JSON.stringify(data, null, 2), 'utf8');
}

export function runUpdateOnce() {
  const checkedAt = new Date().toISOString();
  try {
    sh(`git fetch origin ${BRANCH}`);
    const behind = Number(sh(`git rev-list --count HEAD..origin/${BRANCH}`) || '0');
    if (behind === 0) {
      const rep = { checkedAt, updated: false, behind: 0, message: `Уже на последней версии (${BRANCH}).` };
      saveReport(rep);
      console.log(`✓ ${rep.message}`);
      return rep;
    }

    const beforeHead = sh('git rev-parse --short HEAD');
    try {
      sh(`git pull --ff-only origin ${BRANCH}`);
    } catch {
      const rep = {
        checkedAt,
        updated: false,
        behind,
        message: `Есть ${behind} новых коммитов, но локальные файлы изменены — автообновление отложено (нужен ручной git pull/merge).`,
      };
      saveReport(rep);
      console.log(`⚠ ${rep.message}`);
      return rep;
    }

    const afterHead = sh('git rev-parse --short HEAD');
    const syntaxErrors = [];
    const toolsDir = path.join(ROOT, 'tools');
    if (fs.existsSync(toolsDir)) {
      for (const f of fs.readdirSync(toolsDir).filter((n) => n.endsWith('.mjs'))) {
        try {
          sh(`node --check "tools/${f}"`);
        } catch {
          syntaxErrors.push(`tools/${f}`);
        }
      }
    }

    const rep = {
      checkedAt,
      updated: true,
      behind,
      from: beforeHead,
      to: afterHead,
      syntaxErrors,
      message: `Обновлено: ${beforeHead} → ${afterHead} (+${behind} коммитов).${syntaxErrors.length ? ` Ошибки синтаксиса: ${syntaxErrors.join(', ')}` : ' Синтаксис OK.'}`,
    };
    saveReport(rep);
    console.log(`✓ ${rep.message}`);
    return rep;
  } catch (e) {
    const rep = { checkedAt, updated: false, error: e.message };
    saveReport(rep);
    console.error(`⚠ Ошибка автообновления: ${e.message}`);
    return rep;
  }
}

const watchIdx = process.argv.indexOf('--watch');
if (import.meta.url === `file://${process.argv[1]}`) {
  runUpdateOnce();
  if (watchIdx >= 0) {
    const mins = Math.max(5, Number(process.argv[watchIdx + 1]) || 30);
    console.log(`Режим автообновления включён: проверка GitHub каждые ${mins} мин.`);
    setInterval(() => runUpdateOnce(), mins * 60 * 1000);
  }
}
