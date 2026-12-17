export interface LlmProviderEndpoint {
  name: string;
  kind: 'gemini' | 'openai_compatible';
  baseUrl: string;
  apiKey?: string;
  model: string;
}

export class MultiModelRouter {
  constructor(private readonly providers: LlmProviderEndpoint[]) {
    if (providers.length === 0) {
      throw new Error('MultiModelRouter requires at least one provider');
    }
  }

  async completeJson(systemPrompt: string, userPrompt: string): Promise<{ provider: string; text: string }> {
    const errors: string[] = [];

    for (const p of this.providers) {
      try {
        const text =
          p.kind === 'gemini'
            ? await this.callGemini(p, systemPrompt, userPrompt)
            : await this.callOpenAiCompatible(p, systemPrompt, userPrompt);
        return { provider: p.name, text };
      } catch (err) {
        errors.push(`${p.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    throw new Error(`All LLM providers failed -> ${errors.join(' | ')}`);
  }

  private async callGemini(p: LlmProviderEndpoint, sys: string, user: string): Promise<string> {
    const url = `${p.baseUrl.replace(/\/+$/, '')}/models/${encodeURIComponent(p.model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(p.apiKey ? { 'x-goog-api-key': p.apiKey } : {}),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as any;
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== 'string' || !text.trim()) throw new Error('Empty response');
    return text;
  }

  private async callOpenAiCompatible(p: LlmProviderEndpoint, sys: string, user: string): Promise<string> {
    const url = `${p.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: p.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as any;
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('Empty response');
    return text;
  }
}
