import { afterEach, describe, expect, it } from 'vitest';
import { isAssistantApiAuthorized } from './assistant-api-auth';

const originalToken = process.env.OSIRIS_ASSISTANT_API_TOKEN;

afterEach(() => {
  if (originalToken === undefined) delete process.env.OSIRIS_ASSISTANT_API_TOKEN;
  else process.env.OSIRIS_ASSISTANT_API_TOKEN = originalToken;
});

describe('isAssistantApiAuthorized', () => {
  it('fails closed when the owner token is not configured', () => {
    delete process.env.OSIRIS_ASSISTANT_API_TOKEN;
    expect(isAssistantApiAuthorized(new Request('http://localhost'))).toBe(false);
  });

  it('rejects weak configured tokens', () => {
    process.env.OSIRIS_ASSISTANT_API_TOKEN = 'short';
    expect(isAssistantApiAuthorized(new Request('http://localhost', {
      headers: { authorization: 'Bearer short' },
    }))).toBe(false);
  });

  it('accepts the exact configured bearer token', () => {
    const token = 'a'.repeat(48);
    process.env.OSIRIS_ASSISTANT_API_TOKEN = token;
    expect(isAssistantApiAuthorized(new Request('http://localhost', {
      headers: { authorization: `Bearer ${token}` },
    }))).toBe(true);
  });

  it('rejects missing and incorrect bearer tokens', () => {
    process.env.OSIRIS_ASSISTANT_API_TOKEN = 'a'.repeat(48);
    expect(isAssistantApiAuthorized(new Request('http://localhost'))).toBe(false);
    expect(isAssistantApiAuthorized(new Request('http://localhost', {
      headers: { authorization: `Bearer ${'b'.repeat(48)}` },
    }))).toBe(false);
  });
});
