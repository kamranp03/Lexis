import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Loader2, BookOpen, Gauge, Wrench, CornerDownLeft, MessageSquareText, Eraser, Lock } from 'lucide-react';
import { LogoMark } from '../components/brand/Logo';
import { Switch } from '../components/ui/controls';
import { toast } from '../stores/toastStore';
import { useAppStore } from '../stores/appStore';
import { QueryEditor } from '../components/query/QueryEditor';
import { ResultsPanel } from '../components/results/ResultsPanel';
import { executeQuery, getHistory, aiExplainResults, aiOptimize, aiFixError, aiNlToQuery, errorMessage } from '../api/client';
import { engine, isReadOnlyQuery } from '../lib/engines';

export function ConsoleView() {
  const { activeConnection, queryText, queryResult, isExecuting, setQueryText, setQueryResult, setIsExecuting, setHistory, setNotes, setShowConnectionModal, prefs, setPrefs, openSettings } = useAppStore();
  const [busy, setBusy] = useState<null | 'explain' | 'optimize' | 'fix' | 'describe'>(null);
  const [prompt, setPrompt] = useState('');
  const [describeMsg, setDescribeMsg] = useState<{ tone: 'info'; text: string } | null>(null);

  /** AI request failed: a pop-up with the reason, plus a shortcut when the AI isn't set up. */
  const aiFailed = (title: string, detail?: string) => {
    const setup = /AI Settings|API key|sign in|not available/i.test(detail ?? '');
    toast.error(title, { detail: detail || 'No response came back. Try again.', action: setup ? { label: 'Open AI settings', run: () => openSettings('ai') } : undefined });
  };
  const askRef = useRef<HTMLInputElement>(null);

  // "/" jumps to the plain-English bar (unless you're typing somewhere already).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      askRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [split, setSplit] = useState(() => Number(localStorage.getItem('lexis-split')) || 0.45);
  const boxRef = useRef<HTMLDivElement>(null);

  const refreshHistory = useCallback(() => {
    if (activeConnection) getHistory({ connection_id: activeConnection.id, limit: 100 }).then(setHistory).catch(() => {});
  }, [activeConnection, setHistory]);

  const run = useCallback(async (text?: string) => {
    const q = (text ?? useAppStore.getState().queryText).trim();
    if (!activeConnection || !q) return;
    setIsExecuting(true); setQueryResult(null);
    try {
      let result = await executeQuery(activeConnection.id, q);
      if (result.requires_confirmation && window.confirm(`${result.error}\n\nRun it anyway?`)) {
        result = await executeQuery(activeConnection.id, q, true);
      }
      setQueryResult(result);
      refreshHistory();
    } catch (err) {
      setQueryResult({ error: err instanceof Error ? err.message : 'Unknown error', row_count: 0, execution_ms: 0, db_type: '' });
    }
    setIsExecuting(false);
  }, [activeConnection, refreshHistory, setIsExecuting, setQueryResult]);

  const explain = async () => {
    if (!activeConnection || !queryResult || !prefs.shareRowsWithAI) return;
    setBusy('explain');
    try {
      const r = await aiExplainResults(activeConnection.id, queryText, queryResult.rows || queryResult.documents || []);
      if (r.explanation) setNotes(r.explanation);
      else aiFailed("Couldn't explain these results", r.error);
    } catch (e) { aiFailed("Couldn't explain these results", errorMessage(e)); }
    setBusy(null);
  };

  const optimize = async () => {
    if (!activeConnection || !queryText.trim()) return;
    setBusy('optimize');
    try {
      const r = await aiOptimize(activeConnection.id, queryText);
      if (r.optimization) setNotes(r.optimization);
      else aiFailed("Couldn't review this query", r.error);
    } catch (e) { aiFailed("Couldn't review this query", errorMessage(e)); }
    setBusy(null);
  };

  const fix = async () => {
    if (!activeConnection || !queryText.trim()) return;
    setBusy('fix');
    try {
      const err = queryResult?.error || 'No execution error was captured. Review and correct this query using the database schema.';
      const r = await aiFixError(activeConnection.id, queryText, err);
      if (r.fixed_query) {
        const fixed = r.fixed_query.trim();
        setQueryText(fixed); setQueryResult(null);
        setNotes(['Corrected query placed in the editor. Press **Run** to execute it.', '', '```sql', fixed, '```'].join('\n'));
      } else aiFailed("Couldn't fix this query", r.error ?? 'No corrected query came back.');
    } catch (e) { aiFailed("Couldn't fix this query", errorMessage(e)); }
    setBusy(null);
  };

  const describe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConnection || !prompt.trim()) return;
    setBusy('describe'); setDescribeMsg(null);
    try {
      const r = await aiNlToQuery(activeConnection.id, prompt.trim(), true);
      if (r.generated_query) {
        const q = r.generated_query;
        setQueryText(q);
        // Only queries that read data run by themselves; anything else waits for Run.
        if (prefs.autoRunNl && isReadOnlyQuery(q, activeConnection.db_type)) {
          setDescribeMsg(null);
          await run(q);
        } else {
          setQueryResult(null);
          setDescribeMsg({ tone: 'info', text: isReadOnlyQuery(q, activeConnection.db_type) ? 'Query written. Review it, then press Run.' : 'This query changes data, so it was not run. Review it, then press Run.' });
        }
      } else aiFailed("Couldn't write the query", r.error || 'Try describing it differently.');
    } catch (err) { aiFailed("Couldn't write the query", errorMessage(err)); }
    setBusy(null);
  };

  const startResize = (e: React.PointerEvent) => {
    const box = boxRef.current; if (!box) return;
    const r = box.getBoundingClientRect();
    const move = (ev: PointerEvent) => setSplit(Math.min(0.8, Math.max(0.15, (ev.clientY - r.top) / r.height)));
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      setSplit((s) => { localStorage.setItem('lexis-split', String(s)); return s; });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };

  if (!activeConnection) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <p className="text-[13px] text-ink-muted">Pick a database in the explorer to open a console.</p>
        <button className="btn btn-outline mt-4" onClick={() => setShowConnectionModal(true)}>New connection</button>
      </div>
    );
  }

  const isMongo = activeConnection.db_type === 'mongodb';
  const hasQuery = !!queryText.trim();
  const hasResult = !!queryResult && !queryResult.error;

  const describing = busy === 'describe';

  return (
    <div className="flex h-full flex-col p-3">
      {/* Ask in plain English: the main way in, so it comes first and stands out */}
      <form
        onSubmit={describe}
        className="card mb-3 shrink-0 overflow-hidden transition-[border-color,box-shadow] focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]"
      >
        <div className="flex items-center gap-3 px-3.5 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-accent-soft text-accent">
            {describing ? <LogoMark size={18} animated /> : <MessageSquareText size={16} strokeWidth={1.75} />}
          </span>
          <input
            ref={askRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, 2000))}
            disabled={describing}
            aria-label="Ask in plain English"
            placeholder={`Ask in plain English, e.g. "${isMongo ? 'orders placed this week' : 'top 10 customers by total order value'}"`}
            className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-faint focus-visible:shadow-none disabled:opacity-60"
          />
          {!prompt && !describing && <span className="kbd hidden sm:inline-flex" title="Press / to focus">/</span>}
          <button type="submit" className="btn btn-dark btn-lg" disabled={!prompt.trim() || describing}>
            {describing ? 'Writing…' : 'Write query'}
            {!describing && <CornerDownLeft size={13} className="opacity-70" />}
          </button>
        </div>
        <div className="flex items-center gap-3 border-t border-line bg-subtle px-3.5 py-1.5 text-[11.5px]">
          {describeMsg ? (
            <span className="min-w-0 truncate text-ink-muted">{describeMsg.text}</span>
          ) : describing ? (
            <span className="text-ink-muted">Reading your schema and writing the query…</span>
          ) : (
            <button type="button" className="flex min-w-0 items-center gap-1.5 truncate text-ink-faint hover:text-ink-muted" onClick={() => openSettings('privacy')}>
              <Lock size={11} className="shrink-0" /> The AI sees table and column names, never your rows.
            </button>
          )}
          <label className="ml-auto flex shrink-0 items-center gap-2 text-ink-muted">
            Run automatically
            <Switch label="Run read-only queries automatically" checked={prefs.autoRunNl} onChange={(v) => setPrefs({ autoRunNl: v })} />
          </label>
        </div>
      </form>

      <div ref={boxRef} className="flex min-h-0 flex-1 flex-col">
      {/* Editor */}
      <section className="card flex min-h-0 flex-col overflow-hidden" style={{ height: `${split * 100}%` }}>
        <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
          <button className="btn btn-primary" onClick={() => run()} disabled={isExecuting || !hasQuery}>
            {isExecuting ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
            {isExecuting ? 'Running' : 'Run'}
            <span className="ml-1 flex items-center opacity-70"><CornerDownLeft size={11} /></span>
          </button>
          <span className="mx-1 h-5 w-px bg-line" />
          <button
            className="btn btn-ghost" onClick={explain} disabled={!hasResult || !!busy || !prefs.shareRowsWithAI}
            title={prefs.shareRowsWithAI ? 'Summarise what the result set shows (sends the first 20 rows to the AI)' : 'Turned off in Settings → Privacy & data'}
          >
            {busy === 'explain' ? <Loader2 size={13} className="animate-spin" /> : <BookOpen size={13} />} Explain
          </button>
          <button className="btn btn-ghost" onClick={optimize} disabled={!hasQuery || !!busy} title="Review the query for performance">
            {busy === 'optimize' ? <Loader2 size={13} className="animate-spin" /> : <Gauge size={13} />} Optimize
          </button>
          <button className="btn btn-ghost" onClick={fix} disabled={!hasQuery || !!busy || isExecuting} title="Correct errors in the query">
            {busy === 'fix' ? <Loader2 size={13} className="animate-spin" /> : <Wrench size={13} />} Fix
          </button>
          <button className="btn btn-ghost" onClick={() => setQueryText('')} disabled={!hasQuery} title="Clear editor" aria-label="Clear editor"><Eraser size={13} /></button>
          <div className="ml-auto flex items-center gap-2 text-[11.5px] text-ink-faint">
            <span>{engine(activeConnection.db_type).label} · {isMongo ? 'JSON' : 'SQL'}</span>
            <span className="kbd">Ctrl</span><span className="kbd">↵</span>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <QueryEditor onExecute={() => run()} />
        </div>
      </section>

      {/* Splitter */}
      <div onPointerDown={startResize} className="group flex h-3 shrink-0 cursor-row-resize items-center justify-center">
        <span className="h-1 w-10 rounded-full bg-line-strong transition-colors group-hover:bg-ink-faint" />
      </div>

      {/* Results */}
      <section className="card min-h-0 flex-1 overflow-hidden">
        <ResultsPanel />
      </section>
      </div>
    </div>
  );
}
