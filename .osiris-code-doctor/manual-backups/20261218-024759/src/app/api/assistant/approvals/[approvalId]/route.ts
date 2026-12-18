import { NextResponse } from 'next/server';
import { getOsirisRuntime } from '../../../../../lib/assistant-runtime';

export async function POST(
  req: Request,
  context: { params: Promise<{ approvalId: string }> },
) {
  const { approvalId } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const decision = body.decision;
  const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
  if ((decision !== 'approved' && decision !== 'rejected') || !deviceId) {
    return NextResponse.json({ error: 'Invalid decision or deviceId' }, { status: 400 });
  }

  try {
    const rt = getOsirisRuntime();
    const task = await rt.orchestrator.resolveApproval(approvalId, decision, deviceId);
    return NextResponse.json({ task });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to resolve approval' },
      { status: 404 },
    );
  }
}
