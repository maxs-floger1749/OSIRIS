import { describe, expect, it } from 'vitest';
import { allowsCloudFallback, resolveJarvisMode } from './mode';

describe('JARVIS runtime mode policy', () => {
  it('defaults to local-only when no mode is supplied', () => {
    expect(resolveJarvisMode(undefined)).toBe('local');
  });

  it('keeps unknown modes local-only', () => {
    expect(resolveJarvisMode('automatic-cloud')).toBe('local');
  });

  it('preserves explicit supported modes', () => {
    expect(resolveJarvisMode('ollama')).toBe('ollama');
    expect(resolveJarvisMode('coop')).toBe('coop');
    expect(resolveJarvisMode('api')).toBe('api');
  });

  it('never allows cloud fallback in local modes', () => {
    expect(allowsCloudFallback('local')).toBe(false);
    expect(allowsCloudFallback('ollama')).toBe(false);
  });

  it('allows cloud only after explicit cloud-capable mode selection', () => {
    expect(allowsCloudFallback('coop')).toBe(true);
    expect(allowsCloudFallback('api')).toBe(true);
  });
});
