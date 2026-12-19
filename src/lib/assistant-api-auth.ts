import { timingSafeEqual } from 'node:crypto';

/**
 * Fail-closed guard for owner-only assistant task endpoints.
 * Configure OSIRIS_ASSISTANT_API_TOKEN with a high-entropy secret and send
 * it as an Authorization: Bearer header from a trusted local client.
 */
export function isAssistantApiAuthorized(request: Request): boolean {
  const expected = process.env.OSIRIS_ASSISTANT_API_TOKEN;
  if (!expected || expected.length < 32) return false;

  const authorization = request.headers.get('authorization') ?? '';
  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!match) return false;

  const actualBytes = Buffer.from(match[1], 'utf8');
  const expectedBytes = Buffer.from(expected, 'utf8');
  if (actualBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(actualBytes, expectedBytes);
}
