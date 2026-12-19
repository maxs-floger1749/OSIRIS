import { NextResponse } from 'next/server';
import { getOsirisRuntime } from '../../../../lib/assistant-runtime';
import { isAssistantApiAuthorized } from '../../../../lib/assistant-api-auth';

const MAX_BODY_BYTES = 32 * 1024;
const OWNER_USER_ID = process.env.OSIRIS_OWNER_USER_ID?.trim() || 'owner';
const OWNER_DEVICE_ID = 'authenticated-owner-client';

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export async function GET(req: Request) {
  if (!isAssistantApiAuthorized(req)) return unauthorized();

  const { searchParams } = new URL(req.url);
  const taskId = searchParams.get('taskId');
  const rt = getOsirisRuntime();

  if (taskId) {
    const task = await rt.taskStore.get(taskId);
    if (!task || task.userId !== OWNER_USER_ID) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }
    return NextResponse.json({ mode: rt.mode, task });
  }

  const tasks = rt.taskStore.list ? await rt.taskStore.list() : [];
  return NextResponse.json({
    mode: rt.mode,
    tasks: tasks.filter((task) => task.userId === OWNER_USER_ID),
  });
}

export async function POST(req: Request) {
  if (!isAssistantApiAuthorized(req)) return unauthorized();

  const raw = await req.text();
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const platform = body.platform === 'android' || body.platform === 'desktop' ? body.platform : 'web';
  const inputMode = body.inputMode === 'voice' ? 'voice' : 'text';

  if (!prompt || prompt.length > 4000) {
    return NextResponse.json({ error: 'Invalid prompt' }, { status: 400 });
  }

  const rt = getOsirisRuntime();
  const task = await rt.orchestrator.submitTask({
    userId: OWNER_USER_ID,
    originDeviceId: OWNER_DEVICE_ID,
    originPlatform: platform,
    inputMode,
    prompt,
    // Least privilege: read-only memory access. Additional scopes must be
    // introduced by a reviewed, per-tool approval flow, never by client input.
    grantedScopes: ['memory:read'],
  });

  void rt.orchestrator.runTask(task.taskId);
  return NextResponse.json({ mode: rt.mode, task }, { status: 202 });
}
