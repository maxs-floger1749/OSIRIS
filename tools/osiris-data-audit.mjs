import fs from 'node:fs';
import path from 'node:path';

const DATA = path.join(process.cwd(), '.osiris_data');

const files = [
  'training_pairs.jsonl',
  'training_pairs_verified.jsonl'
];

function readJsonl(file) {
  const fullPath = path.join(DATA, file);

  if (!fs.existsSync(fullPath)) {
    return { records: [], errors: 0, missing: true };
  }

  const lines = fs.readFileSync(fullPath, 'utf8')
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

  return { records, errors, missing: false };
}

function getMessages(record) {
  const messages = record.messages || [];
  return {
    user: messages.find(x => x.role === 'user')?.content || '',
    assistant: messages.find(x => x.role === 'assistant')?.content || ''
  };
}

function analyze(file) {
  const result = readJsonl(file);
  const seen = new Set();

  let duplicates = 0;
  let missingTopic = 0;
  let missingTeacher = 0;
  let missingSource = 0;
  let explicitVerified = 0;
  let explicitUnverified = 0;
  let invalidScore = 0;

  for (const record of result.records) {
    const { user, assistant } = getMessages(record);
    const key = `${user.trim().toLowerCase()}|${assistant.trim().toLowerCase()}`;

    if (seen.has(key)) duplicates++;
    seen.add(key);

    if (!record.topic) missingTopic++;
    if (!record.teacher) missingTeacher++;
    if (!record.sourceUrl && !record.sources?.length) missingSource++;

    if (record.verificationStatus === 'verified') explicitVerified++;
    if (
      !record.verificationStatus ||
      record.verificationStatus === 'unverified'
    ) explicitUnverified++;

    if (
      typeof record.score !== 'number' ||
      record.score < 0 ||
      record.score > 10
    ) invalidScore++;
  }

  return {
    file,
    records: result.records.length,
    parseErrors: result.errors,
    missingFile: result.missing,
    duplicates,
    missingTopic,
    missingTeacher,
    missingSource,
    explicitVerified,
    explicitUnverified,
    invalidScore
  };
}

const report = {
  createdAt: new Date().toISOString(),
  files: files.map(analyze),
  policy: {
    sourceRequiredForVerification: true,
    independentEvidenceRequired: true,
    legacyRecordsAutomaticallyVerified: false
  }
};

fs.writeFileSync(
  path.join(DATA, 'osiris-data-audit.json'),
  JSON.stringify(report, null, 2)
);

console.log(JSON.stringify(report, null, 2));
console.log('\nАудит завершён. Исходные датасеты не изменялись.');
