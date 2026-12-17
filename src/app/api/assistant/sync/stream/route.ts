import { getOsirisRuntime } from '../../../../../lib/assistant-runtime';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId')?.trim() || 'owner';
  const afterSeq = Number(searchParams.get('afterSeq') ?? '0') || 0;
  const rt = getOsirisRuntime();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown, id?: number) => {
        const prefix = id !== undefined ? `id: ${id}\n` : '';
        controller.enqueue(encoder.encode(`${prefix}data: ${JSON.stringify(data)}\n\n`));
      };

      const missed = await rt.syncPublisher.listAfter(userId, afterSeq);
      for (const ev of missed) {
        send(ev, ev.eventSeq);
      }

      const unsubscribe = rt.syncPublisher.subscribe(userId, (ev) => {
        send(ev, ev.eventSeq);
      });

      const keepAlive = setInterval(() => {
        controller.enqueue(encoder.encode(': ping\n\n'));
      }, 20_000);

      req.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        unsubscribe();
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
