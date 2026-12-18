import { NextResponse } from 'next/server';
import { getOsirisRuntime } from '../../../../lib/assistant-runtime';

const MAX_BODY_BYTES = 32 * 1024;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const taskId = searchParams.get('taskId');
  const rt = getOsirisRuntime();

  if (taskId) {
    const task = await rt.taskStore.get(taskId);
    if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    return NextResponse.json({ mode: rt.mode, task });
  }

  const tasks = rt.taskStore.list ? await rt.taskStore.list() : [];
  return NextResponse.json({ mode: rt.mode, tasks });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
  const platform = body.platform === 'android' || body.platform === 'desktop' ? body.platform : 'web';
  const inputMode = body.inputMode === 'voice' ? 'voice' : 'text';
  const userId = typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : 'owner';

  if (!prompt || prompt.length > 4000 || !deviceId) {
    return NextResponse.json({ error: 'Invalid prompt or deviceId' }, { status: 400 });
  }

  const rt = getOsirisRuntime();
  const task = await rt.orchestrator.submitTask({
    userId,
    originDeviceId: deviceId,
    originPlatform: platform,
    inputMode,
    prompt,
    grantedScopes: ['memory:read', 'osint:read', 'git:write'],
  });

  void rt.orchestrator.runTask(task.taskId);
  return NextResponse.json({ mode: rt.mode, task }, { status: 202 });
}
