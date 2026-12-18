import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = process.cwd();
const data = path.join(root, '.osiris_data');

const count = file => {
  try {
    return fs.readFileSync(path.join(data, file), 'utf8')
      .split('\n').filter(Boolean).length;
  } catch {
    return 0;
  }
};

const read = file => {
  try {
    return JSON.parse(fs.readFileSync(path.join(data, file), 'utf8'));
  } catch {
    return null;
  }
};

const report = {
  timestamp: new Date().toISOString(),
  system: {
    platform: process.platform,
    architecture: process.arch,
    node: process.version,
    totalMemoryMB: Math.round(os.totalmem() / 1048576),
    freeMemoryMB: Math.round(os.freemem() / 1048576),
    uptimeSeconds: os.uptime()
  },
  core: read('osiris-core.json'),
  knowledge: {
    trainingPairs: count('training_pairs.jsonl'),
    legacyVerifiedFile: count('training_pairs_verified.jsonl'),
    approved: count('knowledge-approved.jsonl'),
    reviewQueue: count('knowledge-review-queue.jsonl')
  },
  reports: {
    dataAudit: !!read('osiris-data-audit.json'),
    knowledgeGate: !!read('knowledge-gate-report.json'),
    improvementPlan: !!read('improvement-proposals.json')
  },
  safety: {
    productionCodeModifiedByMonitor: false,
    automaticProductionChanges: false
  }
};

fs.writeFileSync(
  path.join(data, 'osiris-system-status.json'),
  JSON.stringify(report, null, 2)
);

console.log(JSON.stringify(report, null, 2));
