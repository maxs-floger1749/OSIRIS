import { NextResponse } from 'next/server';
import { listPlugins } from '@/lib/jarvis/plugins';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Lists built-in OSIRIS plugins and their permission requirements. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    architecture: 'single-intelligence',
    plugins: listPlugins(),
    externalPlugins: {
      supported: false,
      note: 'External OAuth/plugin execution is not connected yet. No third-party account is implied to be connected.',
    },
  }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
