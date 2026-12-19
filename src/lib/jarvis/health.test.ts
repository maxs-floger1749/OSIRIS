import { describe, expect, it, vi } from 'vitest';
import { getJarvisHealth } from './health';

describe('JARVIS capability health', () => {
  it('reports the local model ready without exposing provider secrets', async () => {
    const fetcher = vi.fn(async () => Response.json({ models: [{ name: 'qwen2.5:3b' }] }));
    const result = await getJarvisHealth({
      OLLAMA_MODEL: 'qwen2.5:3b',
      JARVIS_API_KEY: 'never-return-this',
      SEARXNG_URL: 'http://search.internal',
    }, fetcher);
    expect(result.status).toBe('ready');
    expect(result.capabilities.localModel.available).toBe(true);
    expect(result.capabilities.cloudModel.configured).toBe(true);
    expect(result.capabilities.webSearch.configured).toBe(true);
    expect(JSON.stringify(result)).not.toContain('never-return-this');
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('reports degraded when Ollama is unavailable', async () => {
    const result = await getJarvisHealth({}, async () => { throw new Error('offline'); });
    expect(result.status).toBe('degraded');
    expect(result.capabilities.localModel.available).toBe(false);
  });

  it('does not contact non-local Ollama endpoints', async () => {
    const fetcher = vi.fn();
    const result = await getJarvisHealth({ OLLAMA_URL: 'https://example.com' }, fetcher);
    expect(result.status).toBe('degraded');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not mark a different installed model as available', async () => {
    const result = await getJarvisHealth({ OLLAMA_MODEL: 'qwen2.5:3b' },
      async () => Response.json({ models: [{ name: 'llama3:8b' }] }));
    expect(result.capabilities.localModel.available).toBe(false);
  });
});
