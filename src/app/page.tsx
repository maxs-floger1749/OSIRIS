'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface WebSource {
  title: string;
  url: string;
  snippet: string;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: string;
  sources?: WebSource[];
  learnedBy?: string;
  qualityScore?: number;
}

interface BrainStatus {
  ollamaOnline: boolean;
  ollamaModel: string;
  apiConfigured: boolean;
  apiModel: string;
  searxConfigured: boolean;
}

interface AwayReport {
  newPairs: number;
  newFacts: number;
  topics: string[];
  highlights: string[];
}

interface Stats {
  memories: number;
  tasksActive: number;
  knowledge: number;
  verifiedPairs: number;
  trainingPairs: number;
}

type BrainMode = 'coop' | 'ollama' | 'api' | 'local';

const MODES: Array<{ id: BrainMode; label: string; hint: string }> = [
  { id: 'coop', label: 'Совместно', hint: 'Оба мозга работают и учатся друг у друга' },
  { id: 'ollama', label: 'Свой ИИ', hint: 'Только локальная Ollama без ключей' },
  { id: 'api', label: 'API', hint: 'Только облачный резерв' },
  { id: 'local', label: 'Офлайн', hint: 'Память, задачи и быстрые команды' },
];

const QUICK_CHIPS = [
  'Статус системы',
  'Мои задачи',
  'Что ты помнишь',
  'Опыт',
  'Найди свежие новости про ИИ',
  'Погода Москва',
];

function sourceLabel(src?: string): string {
  if (!src) return 'OSIRIS';
  if (src.startsWith('ollama:')) return `🧠 ${src.slice(7)}`;
  if (src.startsWith('api:')) return `⚡ ${src.slice(4)}`;
  if (src === 'web-only') return '🌐 Веб-поиск';
  if (src.startsWith('local-')) return '💾 Локально';
  return src;
}

export default function OsirisUxProPage() {
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [stats, setStats] = useState<Stats>({ memories: 0, tasksActive: 0, knowledge: 0, verifiedPairs: 0, trainingPairs: 0 });
  const [brains, setBrains] = useState<BrainStatus | null>(null);
  const [mode, setMode] = useState<BrainMode>('ollama');
  const [webSearch, setWebSearch] = useState(true);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [showPanel, setShowPanel] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [awayReport, setAwayReport] = useState<AwayReport | null>(null);

  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef<boolean>(true);
  const recRef = useRef<any>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollBoxRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  const handleScroll = () => {
    const el = scrollBoxRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = dist < 120;
    nearBottomRef.current = isNear;
    setShowScrollBtn(!isNear);
  };

  const speak = useCallback((text: string, force = false) => {
    if ((!speakReplies && !force) || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/•|✅|⏳|⚡|🧠|💾|🌐/g, ''));
    utter.lang = 'ru-RU';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }, [speakReplies]);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/jarvis/chat', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (Array.isArray(data.history)) setHistory(data.history);
      if (data.stats) setStats(data.stats);
      if (data.awayReport) setAwayReport(data.awayReport);
      if (data.brains) {
        setBrains(data.brains);
        if (data.brains.ollamaOnline && data.brains.apiConfigured) {
          setMode((prev) => (prev === 'ollama' ? 'coop' : prev));
        }
      }
      setError(null);
    } catch {
      setError('Нет связи с /api/jarvis/chat');
    }
  }, []);

  useEffect(() => {
    void loadState();
    const timer = setInterval(() => void loadState(), 6000);
    return () => clearInterval(timer);
  }, [loadState]);

  useEffect(() => {
    if (nearBottomRef.current) scrollToBottom(true);
  }, [history.length, scrollToBottom]);

  // Auto-grow textarea cleanly
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }, [input]);

  const sendMessage = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    setInput('');
    nearBottomRef.current = true;
    try {
      const res = await fetch('/api/jarvis/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, mode, webSearch }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Ошибка ответа');
      } else {
        if (Array.isArray(data.history)) setHistory(data.history);
        if (data.stats) setStats(data.stats);
        if (data.reply?.text) speak(data.reply.text);
        setTimeout(() => scrollToBottom(true), 60);
      }
    } catch {
      setError('Ошибка сети при обращении к серверу');
    } finally {
      setSending(false);
    }
  };

  const dismissAwayReport = async () => {
    setAwayReport(null);
    try {
      await fetch('/api/jarvis/chat', { method: 'PATCH' });
    } catch { /* ignore */ }
  };

  const clearChat = async () => {
    try {
      const res = await fetch('/api/jarvis/chat', { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.history)) setHistory(data.history);
        if (data.stats) setStats(data.stats);
        setShowPanel(false);
      }
    } catch {
      setError('Не удалось очистить историю');
    }
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard error
    }
  };

  const toggleVoice = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Голосовой ввод работает в Chrome на Android.');
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'ru-RU';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) void sendMessage(transcript);
    };
    recRef.current = rec;
    rec.start();
  };

  const onlineDot = brains?.ollamaOnline || brains?.apiConfigured;

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#06090f] text-slate-100 flex flex-col">
      {/* Compact Clean Header */}
      <header className="shrink-0 z-20 backdrop-blur-xl bg-[#080d16]/95 border-b border-cyan-500/20 px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <img
              src="/osiris-logo.jpg"
              alt="OSIRIS"
              className="w-10 h-10 rounded-full object-cover border border-cyan-400/60 shadow-[0_0_12px_rgba(0,229,255,0.4)]"
            />
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#080d16] ${
                onlineDot ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-[0.2em] text-cyan-300 leading-none">OSIRIS</h1>
            <p className="text-[11px] text-slate-400 mt-1 truncate">
              {brains?.ollamaOnline && brains?.apiConfigured
                ? 'Ollama ↔ API (учатся)'
                : brains?.ollamaOnline
                ? `Свой ИИ • ${brains.ollamaModel}`
                : brains?.apiConfigured
                ? `API • ${brains.apiModel}`
                : 'Локальное ядро'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowPanel((v) => !v)}
          className={`px-3 py-2 rounded-xl text-xs font-medium border transition shrink-0 ${
            showPanel
              ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
              : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:border-cyan-500/50'
          }`}
        >
          {showPanel ? 'Закрыть' : '⚙ Панель'}
        </button>
      </header>

      {/* Collapsible Settings & Dashboard Drawer */}
      {showPanel && (
        <div className="shrink-0 z-10 border-b border-cyan-500/25 bg-[#0a111d] px-4 py-3.5 space-y-3 shadow-2xl">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`p-2.5 rounded-xl text-left border transition ${
                    mode === m.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">{m.label}</div>
                  <div className="text-[10px] opacity-75 mt-0.5 leading-tight">{m.hint}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 py-2">
                <div className="text-base font-bold text-cyan-300">{stats.memories}</div>
                <div className="text-[10px] text-slate-400">Память</div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 py-2">
                <div className="text-base font-bold text-amber-300">{stats.tasksActive}</div>
                <div className="text-[10px] text-slate-400">Задачи</div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 py-2">
                <div className="text-base font-bold text-emerald-300">{stats.knowledge}</div>
                <div className="text-[10px] text-slate-400">Опыт</div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 py-2">
                <div className="text-base font-bold text-purple-300">{stats.verifiedPairs}</div>
                <div className="text-[10px] text-slate-400">≥7/10</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setWebSearch((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs border transition ${
                    webSearch
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  Поиск: {webSearch ? 'АВТО' : 'ВЫКЛ'}
                </button>
                <button
                  onClick={() => setSpeakReplies((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs border transition ${
                    speakReplies
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  Голос: {speakReplies ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
              </div>
              <button
                onClick={() => void clearChat()}
                className="px-3 py-1.5 rounded-xl text-xs border border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
              >
                Очистить чат
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smooth Touch-Scrollable Chat History */}
      <div
        ref={scrollBoxRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-3 sm:px-4 py-4"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="w-full max-w-4xl mx-auto space-y-3 pb-4">
          {awayReport && (
            <div className="rounded-2xl border border-purple-400/40 bg-gradient-to-br from-purple-500/15 to-cyan-500/10 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold text-purple-200">
                  📚 Пока тебя не было, я изучил: +{awayReport.newPairs} пар ({awayReport.newFacts} новых фактов)
                </div>
                <button
                  onClick={() => void dismissAwayReport()}
                  className="px-2.5 py-1 rounded-lg text-[11px] bg-purple-500/25 border border-purple-400/40 text-purple-100 shrink-0"
                >
                  Понял
                </button>
              </div>
              {awayReport.topics.length > 0 && (
                <div className="text-[11px] text-cyan-200">
                  Темы: {awayReport.topics.join(' • ')}
                </div>
              )}
              {awayReport.highlights.length > 0 && (
                <ul className="space-y-1 text-[11px] text-slate-200 list-disc pl-4">
                  {awayReport.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}
              <button
                onClick={() =>
                  speak(
                    `Пока тебя не было, я изучил ${awayReport.newPairs} новых обучающих пар` +
                      (awayReport.topics.length ? ` по темам: ${awayReport.topics.join(', ')}` : ''),
                    true
                  )
                }
                className="text-[11px] text-cyan-300 hover:underline"
              >
                🔊 Озвучить сводку
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}

          {history.map((item) => (
            <div key={item.id} className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed space-y-2 ${
                  item.role === 'user'
                    ? 'bg-gradient-to-r from-cyan-500/25 to-emerald-500/20 border border-cyan-400/40 text-white'
                    : 'bg-[#0c121e] border border-slate-800/90 text-slate-100'
                }`}
              >
                <div className="select-text">{item.text}</div>

                {item.sources && item.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-cyan-300/80">Источники</div>
                    {item.sources.map((s, idx) => (
                      <a
                        key={idx}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs text-cyan-300 hover:underline truncate"
                      >
                        [{idx + 1}] {s.title}
                      </a>
                    ))}
                  </div>
                )}

                {item.role === 'assistant' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/60 text-[10px] text-slate-400">
                    <div className="flex items-center gap-2">
                      <span>{sourceLabel(item.source)}</span>
                      {item.qualityScore && (
                        <span className="text-purple-300">• {item.qualityScore}/10</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => speak(item.text, true)}
                        className="px-2 py-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200"
                        title="Озвучить"
                      >
                        🔊
                      </button>
                      <button
                        onClick={() => void copyText(item.id, item.text)}
                        className="px-2 py-0.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200"
                      >
                        {copiedId === item.id ? '✓' : 'Копировать'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-[#0c121e] border border-cyan-500/30 px-4 py-2.5 text-xs text-cyan-300 animate-pulse">
                OSIRIS думает{webSearch ? ' и проверяет сеть' : ''}…
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scroll-to-Bottom Button */}
      {showScrollBtn && (
        <button
          onClick={() => {
            nearBottomRef.current = true;
            scrollToBottom(true);
          }}
          className="fixed right-4 bottom-28 z-30 w-10 h-10 rounded-full bg-cyan-400 text-slate-950 font-bold shadow-lg flex items-center justify-center"
          title="Вниз"
        >
          ↓
        </button>
      )}

      {/* Compact Horizontal Quick Chips + Input Bar */}
      <footer className="shrink-0 z-20 backdrop-blur-xl bg-[#080d16]/95 border-t border-cyan-500/20 px-3 pt-2 pb-3 space-y-2">
        <div className="max-w-4xl mx-auto flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => void sendMessage(chip)}
              className="shrink-0 px-3 py-1.5 rounded-full text-[11px] bg-slate-900 border border-slate-700/80 text-slate-200 hover:border-cyan-400/50 transition"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="max-w-4xl mx-auto flex items-end gap-2"
        >
          <button
            type="button"
            onClick={toggleVoice}
            className={`w-12 h-12 rounded-2xl flex items-center justify-center border text-lg transition shrink-0 ${
              listening
                ? 'bg-rose-500 border-rose-300 text-white animate-pulse'
                : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25'
            }`}
            title="Голосовой ввод"
          >
            {listening ? '■' : '🎙'}
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Напиши или скажи задачу…"
            className="flex-1 min-h-[48px] max-h-[120px] resize-none rounded-2xl bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-4 py-3 text-sm text-white placeholder:text-slate-500 leading-snug"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="h-12 px-4 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-semibold text-sm disabled:opacity-40 transition shrink-0"
          >
            {sending ? '…' : '➤'}
          </button>
        </form>
      </footer>
    </div>
  );
}
