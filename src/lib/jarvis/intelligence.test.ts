import { describe, expect, it } from 'vitest';
import { createIntelligencePlan, mayUseCloudFallback, resolveIntelligenceMode } from './intelligence';

describe('single OSIRIS intelligence routing', () => {
  it('defaults to one local model', () => {
    expect(resolveIntelligenceMode(undefined)).toBe('local');
    expect(createIntelligencePlan(undefined)).toEqual({
      mode: 'local', primary: 'ollama', fallback: 'none', webTools: false,
    });
  });

  it('never fans one request out to multiple primary models', () => {
    const plan = createIntelligencePlan('coop');
    expect(plan.primary).toBe('ollama');
    expect(plan.fallback).toBe('cloud');
    expect(mayUseCloudFallback(plan, false)).toBe(false);
    expect(mayUseCloudFallback(plan, true)).toBe(true);
  });

  it('requires explicit web opt-in and keeps local mode offline', () => {
    expect(createIntelligencePlan('local', true).webTools).toBe(false);
    expect(createIntelligencePlan('ollama', false).webTools).toBe(false);
    expect(createIntelligencePlan('ollama', true).webTools).toBe(true);
  });

  it('uses cloud as primary only when api mode is explicitly selected', () => {
    expect(createIntelligencePlan('api').primary).toBe('cloud');
    expect(createIntelligencePlan('api').fallback).toBe('none');
  });

  it('treats unknown modes as local', () => {
    expect(createIntelligencePlan('automatic-cloud').primary).toBe('ollama');
  });
});
