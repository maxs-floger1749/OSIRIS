import { NextResponse } from 'next/server';
import { getOsirisRuntime } from '../../../../../lib/assistant-runtime';
import { isAssistantApiAuthorized } from '../../../../../lib/assistant-api-auth';

const OWNER_DEVICE_ID = 'authenticated-owner-client';

export async function POST(
  req: Request,
  context: { params: Promise<{ approvalId: string }> },
) {
  if (!isAssistantApiAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { approvalId } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const decision = body.decision;
  if (decision !== 'approved' && decision !== 'rejected') {
    return NextResponse.json({ error: 'Invalid decision' }, { status: 400 });
  }

  try {
    const rt = getOsirisRuntime();
    const task = await rt.orchestrator.resolveApproval(approvalId, decision, OWNER_DEVICE_ID);
    return NextResponse.json({ task });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to resolve approval' },
      { status: 404 },
    );
  }
}
