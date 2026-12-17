import { NextResponse } from 'next/server';
import { getOsirisRuntime } from '../../../../lib/assistant-runtime';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId')?.trim() || 'owner';
  const sinceRaw = searchParams.get('since');
  const sinceDate = sinceRaw ? new Date(sinceRaw) : new Date(Date.now() - 24 * 60 * 60_000);

  if (Number.isNaN(sinceDate.getTime())) {
    return NextResponse.json({ error: 'Invalid since ISO timestamp' }, { status: 400 });
  }

  const rt = getOsirisRuntime();
  const sinceIso = sinceDate.toISOString();
  const memories = await rt.memoryStore.search({ userId, limit: 20 });
  const tasks = rt.taskStore.list ? await rt.taskStore.list() : [];

  const recentMemories = memories.filter((m) => m.updatedAt >= sinceIso);
  const recentTasks = tasks.filter((t) => t.updatedAt >= sinceIso);

  return NextResponse.json({
    mode: rt.mode,
    since: sinceIso,
    learnedMemoriesCount: recentMemories.length,
    completedTasksCount: recentTasks.filter((t) => t.status === 'completed').length,
    failedTasksCount: recentTasks.filter((t) => t.status === 'failed').length,
    pendingApprovalsCount: recentTasks.filter((t) => t.status === 'awaiting_approval').length,
    recentMemories,
    recentTasks,
  });
}
