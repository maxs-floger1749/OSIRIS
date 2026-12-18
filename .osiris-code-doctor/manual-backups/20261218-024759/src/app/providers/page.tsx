'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface Provider {
  id: string;
  name: string;
  apiBase: string;
  model: string;
  maskedKey: string;
  enabled: boolean;
  lastStatus?: string;
}

export default function ProvidersHubPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [apiBase, setApiBase] = useState('');
  const [model, setModel] = useState('');
  const [topic, setTopic] = useState('продвинутое программирование, TypeScript, Next.js и ИИ-агенты');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/jarvis/providers', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setProviders(data.providers || []);
      setEnvConfigured(Boolean(data.envApiConfigured));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const addProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setBusy(true);
    setStatus('Проверяю подключение…');
    try {
      const res = await fetch('/api/jarvis/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', apiKey, apiBase, model }),
      });
      const data = await res.json();
      setStatus(data.connected ? `✓ Подключено: ${data.provider.name} (${data.provider.model})` : `⚠ ${data.status || data.error}`);
      if (res.ok) {
        setApiKey('');
        setApiBase('');
        setModel('');
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    await fetch('/api/jarvis/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id }),
    });
    await load();
  };

  const runTraining = async () => {
    setBusy(true);
    setStatus('Запускаю обучение от всех подключённых ИИ…');
    try {
      const res = await fetch('/api/jarvis/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'train', topic }),
      });
      const data = await res.json();
      if (!res.ok) setStatus(`⚠ ${data.error}`);
      else setStatus(`Готово! Добавлено пар: ${data.addedTotal}\n${(data.reports || []).join('\n')}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#06090f] text-slate-100 p-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-cyan-300">Центр ИИ-провайдеров и обучения</h1>
            <p className="text-xs text-slate-400 mt-1">Вставь любой API-ключ — OSIRIS сам проверит его и добавит в цикл обучения</p>
          </div>
          <Link href="/" className="px-3 py-2 rounded-xl text-xs bg-slate-900 border border-slate-700 hover:border-cyan-400">
            ← В чат
          </Link>
        </header>

        <form onSubmit={addProvider} className="rounded-3xl border border-cyan-500/25 bg-[#0b121f] p-4 space-y-3">
          <div className="text-sm font-semibold text-white">Подключить новый ИИ по токену</div>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Вставь API-ключ (OpenRouter, Groq, OpenAI, TRIKLZ27...)"
            className="w-full h-11 rounded-xl bg-slate-900 border border-slate-700 px-3 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={apiBase}
              onChange={(e) => setApiBase(e.target.value)}
              placeholder="Base URL (необязательно — определится сам)"
              className="h-10 rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Модель (необязательно)"
              className="h-10 rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !apiKey.trim()}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-semibold text-sm disabled:opacity-40"
          >
            {busy ? 'Проверяю…' : 'Подключить и проверить'}
          </button>
        </form>

        <section className="rounded-3xl border border-purple-500/30 bg-[#0d1020] p-4 space-y-3">
          <div className="text-sm font-semibold text-purple-200">Запустить обучение от всех подключённых ИИ</div>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full h-11 rounded-xl bg-slate-900 border border-slate-700 px-3 text-sm focus:border-purple-400 focus:outline-none"
          />
          <button
            onClick={() => void runTraining()}
            disabled={busy}
            className="w-full h-11 rounded-xl bg-purple-500/80 hover:bg-purple-500 text-white font-semibold text-sm disabled:opacity-40"
          >
            {busy ? 'Обучаю…' : 'Обучить мою ИИ (сразу по всем ключам)'}
          </button>
        </section>

        {status && (
          <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs whitespace-pre-wrap text-cyan-100">
            {status}
          </div>
        )}

        <section className="space-y-2">
          <div className="text-xs uppercase tracking-wider text-slate-400">
            Подключённые источники ({providers.length + (envConfigured ? 1 : 0)})
          </div>
          {envConfigured && (
            <div className="rounded-2xl border border-emerald-500/30 bg-[#0b131c] p-3 text-xs flex justify-between items-center">
              <span><strong>ENV (.env.local)</strong> • подключён</span>
              <span className="text-emerald-300">Активен</span>
            </div>
          )}
          {providers.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-800 bg-[#0b111c] p-3 text-xs flex justify-between items-center gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-white truncate">{p.name} • {p.model}</div>
                <div className="text-slate-400 truncate">{p.maskedKey} • {p.lastStatus}</div>
              </div>
              <button onClick={() => void remove(p.id)} className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 shrink-0">
                Удалить
              </button>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
