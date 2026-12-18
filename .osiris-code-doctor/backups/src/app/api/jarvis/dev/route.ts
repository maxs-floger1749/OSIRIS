import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.osiris_data', 'dev_backups');
const IGNORE_DIRS = new Set(['node_modules', '.next', '.git', '.osiris_data']);

function isSafeRelative(relPath: string): string | null {
  if (!relPath || relPath.includes('\0')) return null;
  const resolved = path.resolve(ROOT, relPath);
  if (!resolved.startsWith(ROOT + path.sep)) return null;
  const base = path.basename(resolved).toLowerCase();
  if (base.startsWith('.env')) return null; // Never read or overwrite secret env files
  return resolved;
}

function listTree(dir: string, depth = 0, out: string[] = []): string[] {
  if (depth > 4 || out.length > 300) return out;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (IGNORE_DIRS.has(e.name) || e.name.startsWith('.env')) continue;
    const full = path.join(dir, e.name);
    const rel = path.relative(ROOT, full);
    if (e.isDirectory()) {
      listTree(full, depth + 1, out);
    } else {
      out.push(rel);
      if (out.length >= 300) break;
    }
  }
  return out;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action') || 'tree';

  if (action === 'tree') {
    const files = listTree(ROOT);
    return NextResponse.json({ ok: true, count: files.length, files });
  }

  if (action === 'read') {
    const file = searchParams.get('file') || '';
    const full = isSafeRelative(file);
    if (!full || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      return NextResponse.json({ error: 'Файл не найден или доступ запрещён' }, { status: 400 });
    }
    const content = fs.readFileSync(full, 'utf8').slice(0, 80_000);
    return NextResponse.json({ ok: true, file, content });
  }

  return NextResponse.json({ error: 'Неизвестное действие' }, { status: 400 });
}

export async function POST(req: Request) {
  let body: { action?: unknown; file?: unknown; content?: unknown };
  try {
    body = (await req.json()) as { action?: unknown; file?: unknown; content?: unknown };
  } catch {
    return NextResponse.json({ error: 'Некорректный JSON' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'write') {
    const file = typeof body.file === 'string' ? body.file.trim() : '';
    const content = typeof body.content === 'string' ? body.content : null;
    const full = isSafeRelative(file);
    if (!full || content === null) {
      return NextResponse.json({ error: 'Недопустимый путь или пустой контент' }, { status: 400 });
    }
    if (fs.existsSync(full)) {
      const bakPath = path.join(BACKUP_DIR, `${Date.now()}_${path.basename(full)}.bak`);
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      fs.copyFileSync(full, bakPath);
    } else {
      fs.mkdirSync(path.dirname(full), { recursive: true });
    }
    fs.writeFileSync(full, content, 'utf8');
    return NextResponse.json({ ok: true, file, bytes: Buffer.byteLength(content, 'utf8') });
  }

  if (action === 'check') {
    try {
      const { stdout, stderr } = await execFileAsync('npx', ['tsc', '--noEmit'], {
        cwd: ROOT,
        timeout: 60_000,
      });
      return NextResponse.json({ ok: true, passed: true, output: (stdout + '\n' + stderr).trim().slice(0, 8000) });
    } catch (e: any) {
      const out = ((e?.stdout || '') + '\n' + (e?.stderr || '')).trim().slice(0, 8000);
      return NextResponse.json({ ok: true, passed: false, output: out || 'Ошибка TypeScript' });
    }
  }

  return NextResponse.json({ error: 'Поддерживаются только write и check' }, { status: 400 });
}
