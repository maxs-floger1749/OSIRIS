import fs from 'node:fs';
import path from 'node:path';

const DATA = path.join(process.cwd(), '.osiris_data');
const INPUT = path.join(DATA, 'training_pairs.jsonl');
const APPROVED = path.join(DATA, 'knowledge-approved.jsonl');
const REVIEW = path.join(DATA, 'knowledge-review-queue.jsonl');
const REPORT = path.join(DATA, 'knowledge-gate-report.json');

function readRecords() {
  if (!fs.existsSync(INPUT)) {
    throw new Error('Не найден training_pairs.jsonl');
  }

  const lines = fs.readFileSync(INPUT, 'utf8')
    .split('\n')
    .filter(line => line.trim());

  const records = [];
  let errors = 0;

  for (const line of lines) {
    try {
      records.push(JSON.parse(line));
    } catch {
      errors++;
    }
  }

  return { records, errors };
}

function getSourceUrls(sources) {
  if (!Array.isArray(sources)) return [];

  return sources.map(source => {
    if (typeof source === 'string') return source;
    return source?.url || source?.sourceUrl || '';
  }).filter(Boolean);
}

function checkRecord(record) {
  const verification = record.verification;

  if (
    record.verificationStatus !== 'verified' ||
    !verification ||
    verification.status !== 'verified'
  ) {
    return { approved: false, reason: 'Нет явного статуса проверки' };
  }

  if (!verification.checkedAt || !verification.method) {
    return { approved: false, reason: 'Нет даты или метода проверки' };
  }

  const urls = getSourceUrls(verification.sources);
  const domains = new Set();

  for (const url of urls) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        domains.add(parsed.hostname.toLowerCase());
      }
    } catch {}
  }

  if (domains.size < 2) {
    return {
      approved: false,
      reason: 'Нужно минимум два независимых HTTPS-источника'
    };
  }

  if (
    !Array.isArray(verification.claims) ||
    verification.claims.length === 0
  ) {
    return {
      approved: false,
      reason: 'Нет списка проверенных утверждений'
    };
  }

  return {
    approved: true,
    reason: 'Проверка прошла формальные критерии',
    domains: [...domains]
  };
}

function writeJsonl(file, records) {
  const content = records.map(x => JSON.stringify(x)).join('\n');
  fs.writeFileSync(file, content ? content + '\n' : '');
}

const { records, errors } = readRecords();

const approved = [];
const review = [];

for (const record of records) {
  const result = checkRecord(record);

  if (result.approved) {
    approved.push(record);
  } else {
    review.push({
      record,
      reviewStatus: 'pending',
      reason: result.reason
    });
  }
}

writeJsonl(APPROVED, approved);
writeJsonl(REVIEW, review);

const report = {
  createdAt: new Date().toISOString(),
  inputRecords: records.length,
  malformedLines: errors,
  approved: approved.length,
  pendingReview: review.length,
  policy: {
    minimumIndependentHttpsDomains: 2,
    requiresClaimList: true,
    requiresVerificationMethod: true,
    requiresVerificationTimestamp: true,
    automaticApprovalByScore: false
  },
  warning: 'Формальные критерии не доказывают истинность фактов. Источники и утверждения требуют содержательной проверки.'
};

fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));

console.log(JSON.stringify(report, null, 2));
console.log('\nИсходный датасет не изменён.');
