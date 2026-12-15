import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, TableProperties, X } from 'lucide-react';
import { LogoMark } from '../brand/Logo';
import { useAppStore } from '../../stores/appStore';
import { SQLTable } from './SQLTable';
import { DocumentView } from './DocumentView';
import { Notes } from './Notes';
import { exportCSV, exportJSON } from '../../hooks/useExport';

export function ResultsPanel() {
  const { queryResult, isExecuting, notes, setNotes } = useAppStore();
  const [tab, setTab] = useState<'results' | 'notes'>('results');

  // Follow new notes / new runs, while still letting the user switch tabs.
  const [seen, setSeen] = useState({ notes, isExecuting });
  if (seen.notes !== notes || seen.isExecuting !== isExecuting) {
    setSeen({ notes, isExecuting });
    if (notes && notes !== seen.notes) setTab('notes');
    else if (isExecuting) setTab('results');
  }

  const count = queryResult?.rows?.length ?? queryResult?.documents?.length ?? 0;
  const exportable = !!queryResult && !queryResult.error && count > 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center gap-4 border-b border-line px-3">
        <div className="flex h-full items-center gap-4 text-[12.5px]">
          <TabBtn active={tab === 'results'} onClick={() => setTab('results')}>Query results</TabBtn>
          {notes && (
            <TabBtn active={tab === 'notes'} onClick={() => setTab('notes')}>
              Notes
              <span role="button" aria-label="Dismiss notes" onClick={(e) => { e.stopPropagation(); setNotes(''); setTab('results'); }} className="ml-1 rounded p-0.5 text-ink-faint hover:bg-hover hover:text-ink"><X size={11} /></span>
            </TabBtn>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {isExecuting && <span className="flex items-center gap-2 text-[12px] text-ink-muted"><LogoMark size={14} animated /> Running query</span>}
          {!isExecuting && queryResult && !queryResult.error && (
            <span className="flex items-center gap-1.5 rounded-[6px] bg-pos-bg px-2 py-1 text-[11.5px] text-pos tnum">
              <CheckCircle2 size={12} /> {queryResult.row_count} row{queryResult.row_count === 1 ? '' : 's'} · {queryResult.execution_ms} ms
            </span>
          )}
          {!isExecuting && queryResult?.error && (
            <span className="flex items-center gap-1.5 rounded-[6px] bg-neg-bg px-2 py-1 text-[11.5px] text-neg"><AlertCircle size={12} /> Failed</span>
          )}
          {exportable && (
            <>
              <span className="h-4 w-px bg-line" />
              <button className="btn btn-ghost btn-sm" onClick={() => exportCSV(queryResult!)} disabled={!queryResult?.rows?.length}><Download size={12} /> CSV</button>
              <button className="btn btn-ghost btn-sm" onClick={() => exportJSON(queryResult!)}><Download size={12} /> JSON</button>
            </>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {tab === 'notes' && notes ? <Notes text={notes} /> : <Body />}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`-mb-px flex h-full items-center border-b-2 ${active ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>
      {children}
    </button>
  );
}

function Body() {
  const { queryResult, isExecuting } = useAppStore();

  if (isExecuting) {
    return (
      <div className="space-y-2 p-4">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-6 animate-pulse rounded-[6px] bg-muted" style={{ opacity: 1 - i * 0.17 }} />)}
      </div>
    );
  }

  if (!queryResult) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-ink-faint">
        <TableProperties size={26} strokeWidth={1.4} />
        <span className="text-[12.5px]">Run a query to see results here.</span>
      </div>
    );
  }

  if (queryResult.error) {
    return (
      <div className="p-4">
        <div className="flex items-start gap-3 rounded-[10px] border border-neg/20 bg-neg-bg p-4">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-neg" />
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-neg">The query could not be executed</p>
            <pre className="mt-1.5 whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-ink-2">{queryResult.error}</pre>
            <p className="mt-2 text-[12px] text-ink-muted">Use <b className="font-medium">Fix</b> in the toolbar to get a corrected version.</p>
          </div>
        </div>
      </div>
    );
  }

  return queryResult.db_type === 'mongodb' ? <DocumentView result={queryResult} /> : <SQLTable result={queryResult} />;
}
