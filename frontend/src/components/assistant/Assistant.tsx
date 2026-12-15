import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { ArrowUp, RotateCcw, Settings, X, Lock } from 'lucide-react';
import { askAssistant, getAISettings, errorMessage, type AISettings, type AssistantTurn } from '../../api/client';
import { useAppStore } from '../../stores/appStore';
import { LogoMark } from '../brand/Logo';
import { QUICK_ANSWERS } from './quickAnswers';

/** A small robot head: rounded face, two "line" eyes like the Lexis mark, one antenna. */
export function BotIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5v3" />
      <circle cx="12" cy="3" r="0.9" fill="currentColor" stroke="none" />
      <rect x="4" y="6.5" width="16" height="12.5" rx="4" />
      <path d="M9 11.5v2.5M15 11.5v2.5" strokeWidth={2.2} />
      <path d="M2 11.5v3M22 11.5v3" />
    </svg>
  );
}

const STORE_KEY = 'lexis-assistant-chat';
type Msg = AssistantTurn & { local?: boolean; error?: boolean; needsAI?: boolean };

const loadChat = (): Msg[] => {
  try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]'); } catch { return []; }
};

/** Floating button, bottom right. Hidden while the panel is open. */
export function AssistantLauncher() {
  const { assistantOpen, setAssistantOpen } = useAppStore();
  if (assistantOpen) return null;
  return (
    <button
      onClick={() => setAssistantOpen(true)}
      data-tour="help"
      className="pop-enter fixed bottom-11 right-5 z-40 flex h-11 items-center gap-2 rounded-full bg-ink pl-3 pr-4 text-[12.5px] font-medium text-surface shadow-e3 transition-transform hover:-translate-y-px"
      aria-label="Open the Lexis assistant"
    >
      <BotIcon size={19} /> Help
    </button>
  );
}

/** Right-hand panel: quick answers (instant, no AI used) and questions answered by the user's AI. */
export function AssistantPanel() {
  const { setAssistantOpen, openSettings } = useAppStore();
  const [messages, setMessages] = useState<Msg[]>(loadChat);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [ai, setAI] = useState<AISettings | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { sessionStorage.setItem(STORE_KEY, JSON.stringify(messages)); }, [messages]);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' }); }, [messages, busy]);
  useEffect(() => { inputRef.current?.focus(); getAISettings().then(setAI).catch(() => undefined); }, []);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) setAssistantOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setAssistantOpen]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setInput('');
    const history = [...messages, { role: 'user' as const, content: q }];
    setMessages(history);
    setBusy(true);
    try {
      // Failed questions (and their error notes) are left out, so turns keep alternating.
      const turns: AssistantTurn[] = [];
      for (const m of history) {
        if (m.error) { if (turns.at(-1)?.role === 'user') turns.pop(); continue; }
        turns.push({ role: m.role, content: m.content });
      }
      const r = await askAssistant(turns);
      if (r.answer) setMessages((m) => [...m, { role: 'assistant', content: r.answer! }]);
      else setMessages((m) => [...m, { role: 'assistant', content: r.error || 'No answer came back.', error: true, needsAI: true }]);
      getAISettings().then(setAI).catch(() => undefined); // refresh today's usage
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: errorMessage(e), error: true }]);
    }
    setBusy(false);
  };

  const quick = (i: number) => {
    const qa = QUICK_ANSWERS[i];
    setMessages((m) => [...m, { role: 'user', content: qa.q }, { role: 'assistant', content: qa.a, local: true }]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); }
  };
  const onSubmit = (e: FormEvent) => { e.preventDefault(); send(input); };

  return (
    <aside className="panel-enter flex w-[380px] shrink-0 flex-col border-l border-line bg-surface" aria-label="Lexis assistant">
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-ink text-surface"><BotIcon size={17} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-ink">Lexis Assistant</div>
          <div className="truncate text-[11.5px] text-ink-faint">{aiLabel(ai)}</div>
        </div>
        {messages.length > 0 && (
          <button className="icon-btn" onClick={() => setMessages([])} title="New conversation" aria-label="New conversation"><RotateCcw size={14} /></button>
        )}
        <button className="icon-btn" onClick={() => setAssistantOpen(false)} title="Close (Esc)" aria-label="Close assistant"><X size={15} /></button>
      </div>

      {/* Conversation */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div>
            <p className="text-[13px] leading-relaxed text-ink-2">
              Hi! Ask me how to do anything in Lexis: connecting a database, writing queries, the AI options or your privacy.
            </p>
            <div className="mt-5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint">Common questions</div>
            <div className="mt-2 flex flex-col gap-1.5">
              {QUICK_ANSWERS.map((qa, i) => (
                <button key={qa.q} onClick={() => quick(i)} className="rounded-[8px] border border-line px-3 py-2 text-left text-[12.5px] text-ink-2 transition-colors hover:border-line-strong hover:bg-subtle">
                  {qa.q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((m, i) => m.role === 'user'
              ? <div key={i} className="ml-8 self-end whitespace-pre-wrap rounded-[12px] rounded-br-[4px] bg-muted px-3 py-2 text-[13px] text-ink">{m.content}</div>
              : <Answer key={i} msg={m} onOpenAI={() => openSettings('ai')} />)}
            {busy && (
              <div className="flex items-center gap-2.5 text-[12.5px] text-ink-muted">
                <LogoMark size={18} animated /> Thinking…
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={onSubmit} className="border-t border-line p-3">
        <div className="flex items-end gap-2 rounded-[10px] border border-line-strong bg-surface px-3 py-2 transition-[border-color,box-shadow] focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 2000))}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Ask about Lexis…"
            className="max-h-32 min-h-[22px] flex-1 resize-none bg-transparent text-[13px] leading-[22px] text-ink outline-none placeholder:text-ink-faint focus-visible:shadow-none [field-sizing:content]"
            aria-label="Your question"
          />
          <button type="submit" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-ink text-surface transition-opacity disabled:opacity-30" disabled={!input.trim() || busy} aria-label="Send">
            <ArrowUp size={15} />
          </button>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-faint">
          <Lock size={11} /> Only your messages are sent. The assistant can't see your databases.
        </p>
      </form>
    </aside>
  );
}

function Answer({ msg, onOpenAI }: { msg: Msg; onOpenAI: () => void }) {
  if (msg.error) {
    return (
      <div className="rounded-[10px] border border-neg/25 bg-neg-bg px-3 py-2.5 text-[12.5px] leading-relaxed text-neg">
        {msg.content}
        {msg.needsAI && (
          <button className="btn btn-outline btn-sm mt-2 flex" onClick={onOpenAI}><Settings size={12} /> Open AI settings</button>
        )}
      </div>
    );
  }
  return (
    <div className="text-[13px] leading-relaxed text-ink-2">
      <ReactMarkdown
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
          strong: ({ children }) => <strong className="font-medium text-ink">{children}</strong>,
          ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 marker:text-ink-faint">{children}</ul>,
          ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 marker:text-ink-faint">{children}</ol>,
          a: ({ children }) => <span className="text-ink underline decoration-line-strong">{children}</span>,
          code: ({ children, className }) => className?.includes('language-')
            ? <pre className="my-2 overflow-x-auto rounded-[8px] border border-line bg-subtle px-3 py-2 font-mono text-[11.5px] text-ink"><code>{children}</code></pre>
            : <code className="rounded-[4px] border border-line bg-subtle px-1 py-px font-mono text-[11.5px] text-ink">{children}</code>,
        }}
      >
        {msg.content}
      </ReactMarkdown>
      {msg.local && <div className="mt-1.5 text-[11px] text-ink-faint">Instant answer · no AI request used</div>}
    </div>
  );
}

function aiLabel(ai: AISettings | null): string {
  if (!ai) return 'Answers with your AI settings';
  if (ai.mode === 'local') return 'Answers with Private Local AI';
  if (ai.mode === 'own_key') return `Answers with your ${ai.providers[ai.own_key_provider]?.label ?? ''} key`;
  const { used, limit } = ai.cloud_usage;
  return limit && used !== null ? `Lexis Cloud AI · ${used} of ${limit} used today` : 'Answers with Lexis Cloud AI';
}
