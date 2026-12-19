export interface JarvisHealth {
  status: 'ready' | 'degraded';
  checkedAt: string;
  capabilities: {
    map: true;
    browserVoice: true;
    localModel: { available: boolean; model: string };
    cloudModel: { configured: boolean };
    webSearch: { configured: boolean };
  };
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function localOllamaUrl(raw: string | undefined): string | null {
  const value = (raw || 'http://127.0.0.1:11434').trim();
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (!['localhost', '127.0.0.1', '::1', 'ollama'].includes(host)) return null;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Safe capability snapshot: never returns keys, raw provider URLs, or host details. */
export async function getJarvisHealth(
  env: Record<string, string | undefined> = process.env,
  fetcher: FetchLike = fetch,
): Promise<JarvisHealth> {
  const model = (env.OLLAMA_MODEL || 'qwen2.5:3b').trim().slice(0, 80);
  const base = localOllamaUrl(env.OLLAMA_URL);
  let available = false;

  if (base) {
    try {
      const response = await fetcher(`${base}/api/tags`, { signal: AbortSignal.timeout(1800) });
      if (response.ok) {
        const payload = await response.json() as { models?: Array<{ name?: string; model?: string }> };
        available = Array.isArray(payload.models) &&
          payload.models.some(item => (item.name || item.model || '').split(':')[0] === model.split(':')[0]);
      }
    } catch {
      available = false;
    }
  }

  return {
    status: available ? 'ready' : 'degraded',
    checkedAt: new Date().toISOString(),
    capabilities: {
      map: true,
      browserVoice: true,
      localModel: { available, model },
      cloudModel: { configured: Boolean((env.JARVIS_API_KEY || '').trim()) },
      webSearch: { configured: Boolean((env.SEARXNG_URL || '').trim()) },
    },
  };
}
