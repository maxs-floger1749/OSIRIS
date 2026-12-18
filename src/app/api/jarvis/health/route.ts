import { NextResponse } from 'next/server';
import { getJarvisHealth } from '@/lib/jarvis/health';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public, secret-free readiness probe for the JARVIS features. */
export async function GET() {
  const health = await getJarvisHealth();
  return NextResponse.json(health, {
    status: health.status === 'ready' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
