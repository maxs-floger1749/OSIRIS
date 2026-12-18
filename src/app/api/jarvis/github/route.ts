import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROOT = process.cwd();
const DEFAULT_REPO = 'maxs-floger1749/OSIRIS';

function readEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const file of ['.env', '.env.local']) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) continue;
    for (const raw of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
  return out;
}

function getConfig() {
  const env = readEnv();
  const token = (env.GITHUB_TOKEN || process.env.GITHUB_TOKEN || '').trim();
  const repo = (env.GITHUB_REPO || process.env.GITHUB_REPO || DEFAULT_REPO).trim();
  const branch = (env.GITHUB_BRANCH || process.env.GITHUB_BRANCH || 'main').trim();
  return { token, repo, branch };
}

export async function GET() {
  const { token, repo, branch } = getConfig();
  if (!token) {
    return NextResponse.json({
      ok: true,
      configured: false,
      repo,
      workflow: 'android-apk.yml',
      coderWorkflow: 'osiris-coder.yml',
      branch,
      runs: [],
      note: 'Добавь GITHUB_TOKEN=... (с правом actions:write / repo) в .env.local',
    });
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=8`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
    });
    const data = await res.json();
    const runs = Array.isArray(data?.workflow_runs)
      ? data.workflow_runs.map((r: Record<string, unknown>) => ({
          id: r.id,
          name: r.name,
          status: r.status,
          conclusion: r.conclusion,
          url: r.html_url,
          createdAt: r.created_at,
          branch: r.head_branch,
        }))
      : [];

    return NextResponse.json({
      ok: true,
      configured: true,
      repo,
      workflow: 'android-apk.yml',
      coderWorkflow: 'osiris-coder.yml',
      branch,
      runs,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, configured: true, error: e instanceof Error ? e.message : 'GitHub API error' },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Некорректный JSON' }, { status: 400 });
  }

  const action = String(body.action || '').trim();
  const { token, repo, branch } = getConfig();

  if (action === 'git_status') {
    try {
      const output = execSync('git status --short -- . ":!.osiris_data" && echo "---" && git log -n 5 --oneline', {
        cwd: ROOT,
        encoding: 'utf8',
      });
      return NextResponse.json({ ok: true, output: output.trim() || 'Чисто (нет изменений).' });
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'git error' }, { status: 500 });
    }
  }

  if (!token) {
    return NextResponse.json({ ok: false, error: 'Сначала добавь GITHUB_TOKEN в .env.local.' }, { status: 400 });
  }

  if (action === 'build_apk') {
    const serverUrl = typeof body.serverUrl === 'string' ? body.serverUrl.trim() : '';
    const inputs: Record<string, string> = {};
    if (serverUrl) inputs.server_url = serverUrl;

    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/android-apk.yml/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: branch, inputs }),
    });

    if (r.status === 204) {
      return NextResponse.json({ ok: true, message: `Сборка APK запущена в ${repo} (${branch}).` });
    }
    const errText = await r.text();
    return NextResponse.json({ ok: false, error: `GitHub HTTP ${r.status}: ${errText.slice(0, 220)}` }, { status: 400 });
  }

  if (action === 'run_coder') {
    const task = typeof body.task === 'string' ? body.task.trim() : '';
    const targetBranch = typeof body.targetBranch === 'string' && body.targetBranch.trim()
      ? body.targetBranch.trim()
      : 'osiris/auto-work';
    const runBuild = body.runBuild !== false;

    if (!task) {
      return NextResponse.json({ ok: false, error: 'Опиши задачу для фонового агента (поле task).' }, { status: 400 });
    }

    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/osiris-coder.yml/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ref: branch,
        inputs: {
          task,
          target_branch: targetBranch,
          run_build: runBuild,
        },
      }),
    });

    if (r.status === 204) {
      return NextResponse.json({
        ok: true,
        message: `Фоновый кодер запущен на GitHub Actions (${repo}). Ветка PR: ${targetBranch}`,
      });
    }
    const errText = await r.text();
    return NextResponse.json({ ok: false, error: `GitHub HTTP ${r.status}: ${errText.slice(0, 220)}` }, { status: 400 });
  }

  return NextResponse.json({ ok: false, error: `Неизвестное действие: ${action}` }, { status: 400 });
}
