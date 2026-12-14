import { useCallback, useRef, useState } from 'react';
import { Play, Loader2, BookOpen, Gauge, Wrench, CornerDownLeft, MessageSquareText, Eraser } from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import { QueryEditor } from '../components/query/QueryEditor';
import { ResultsPanel } from '../components/results/ResultsPanel';
import { executeQuery, getHistory, aiExplainResults, aiOptimize, aiFixError, aiNlToQuery } from '../api/client';
import { engine } from '../lib/engines';

export function ConsoleView() {
  const { activeConnection, queryText, queryResult, isExecuting, setQueryText, setQueryResult, setIsExecuting, setHistory, setNotes, setShowConnectionModal } = useAppStore();
  const [busy, setBusy] = useState<null | 'explain' | 'optimize' | 'fix' | 'describe'>(null);
  const [prompt, setPrompt] = useState('');
  const [describeMsg, setDescribeMsg] = useState('');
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
    if (!activeConnection || !queryResult) return;
    setBusy('explain');
    try {
      const r = await aiExplainResults(activeConnection.id, queryText, queryResult.rows || queryResult.documents || []);
      setNotes(r.explanation || `Error: ${r.error ?? 'no response'}`);
    } catch { setNotes('Could not explain these results.'); }
    setBusy(null);
  };

  const optimize = async () => {
    if (!activeConnection || !queryText.trim()) return;
    setBusy('optimize');
    try {
      const r = await aiOptimize(activeConnection.id, queryText);
      setNotes(r.optimization || `Error: ${r.error ?? 'no response'}`);
    } catch { setNotes('Could not review this query.'); }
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
      } else setNotes(`Error: ${r.error ?? 'No corrected query returned.'}`);
    } catch { setNotes('Could not correct this query.'); }
    setBusy(null);
  };

  const describe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConnection || !prompt.trim()) return;
    setBusy('describe'); setDescribeMsg('Writing query…');
    try {
      const r = await aiNlToQuery(activeConnection.id, prompt, true);
      if (r.generated_query) {
        setQueryText(r.generated_query);
        setDescribeMsg('');
        await run(r.generated_query);
      } else setDescribeMsg(r.error || 'No query produced.');
    } catch (err) { setDescribeMsg(err instanceof Error ? err.message : 'Request failed'); }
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

  return (
    <div ref={boxRef} className="flex h-full flex-col gap-0 p-3">
      {/* Editor */}
      <section className="card flex min-h-0 flex-col overflow-hidden" style={{ height: `${split * 100}%` }}>
        <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
          <button className="btn btn-primary" onClick={() => run()} disabled={isExecuting || !hasQuery}>
            {isExecuting ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
            {isExecuting ? 'Running' : 'Run'}
            <span className="ml-1 flex items-center opacity-70"><CornerDownLeft size={11} /></span>
          </button>
          <span className="mx-1 h-5 w-px bg-line" />
          <button className="btn btn-ghost" onClick={explain} disabled={!hasResult || !!busy} title="Summarise what the result set shows">
            {busy === 'explain' ? <Loader2 size={13} className="animate-spin" /> : <BookOpen size={13} />} Explain
          </button>
          <button className="btn btn-ghost" onClick={optimize} disabled={!hasQuery || !!busy} title="Review the query for performance">
            {busy === 'optimize' ? <Loader2 size={13} className="animate-spin" /> : <Gauge size={13} />} Optimize
          </button>
          <button className="btn btn-ghost" onClick={fix} disabled={!hasQuery || !!busy || isExecuting} title="Correct errors in the query">
            {busy === 'fix' ? <Loader2 size={13} className="animate-spin" /> : <Wrench size={13} />} Fix
          </button>
          <button className="btn btn-ghost" onClick={() => setQueryText('')} disabled={!hasQuery} title="Clear editor"><Eraser size={13} /></button>
          <div className="ml-auto flex items-center gap-2 text-[11.5px] text-ink-faint">
            <span>{engine(activeConnection.db_type).label} · {isMongo ? 'JSON' : 'SQL'}</span>
            <span className="kbd">Ctrl</span><span className="kbd">↵</span>
          </div>
        </div>

        <form onSubmit={describe} className="flex items-center gap-2 border-b border-line bg-subtle px-3 py-1.5">
          <MessageSquareText size={14} className="shrink-0 text-ink-faint" />
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={busy === 'describe'}
            placeholder={`Describe a query in plain words, e.g. "${isMongo ? 'orders placed this week' : 'top 10 customers by total order value'}"`}
            className="h-7 min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-faint"
          />
          {describeMsg && <span className="max-w-[40%] truncate text-[11.5px] text-ink-muted">{describeMsg}</span>}
          <button type="submit" className="btn btn-outline btn-sm" disabled={!prompt.trim() || busy === 'describe'}>
            {busy === 'describe' ? <Loader2 size={12} className="animate-spin" /> : null} Write query
          </button>
        </form>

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
  );
}
