import fs from 'node:fs';
import path from 'node:path';
import { runUpdateOnce } from './self-update.mjs';

const ROOT = process.cwd();
const LOG = path.join(ROOT, '.osiris_data', 'autopilot.log');
const OSIRIS_URL = (process.env.OSIRIS_LOCAL_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const UPDATE_MINUTES = Math.max(10, Number(process.env.OSIRIS_UPDATE_MINUTES) || 30);
const HEALTH_MINUTES = Math.max(15, Number(process.env.OSIRIS_HEALTH_MINUTES) || 60);

function log(line) {
  const entry = `[${new Date().toISOString()}] ${line}`;
  console.log(entry);
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, `${entry}\n`, 'utf8');
}

async function checkDoctorHealth() {
  try {
    const r = await fetch(`${OSIRIS_URL}/api/jarvis/doctor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'diagnose' }),
      signal: AbortSignal.timeout(45000),
    });
    const d = await r.json();
    log(`Doctor: ${d?.report?.status || (d?.ok ? 'ok' : d?.error)}`);
  } catch (e) {
    log(`Doctor skipped: ${e.message}`);
  }
}

log(`OSIRIS Autopilot запущен (обновление каждые ${UPDATE_MINUTES} мин, диагностика каждые ${HEALTH_MINUTES} мин).`);
runUpdateOnce();
void checkDoctorHealth();

setInterval(() => {
  const res = runUpdateOnce();
  log(`Self-update: ${res.message || res.error || 'done'}`);
}, UPDATE_MINUTES * 60 * 1000);

setInterval(() => {
  void checkDoctorHealth();
}, HEALTH_MINUTES * 60 * 1000);
