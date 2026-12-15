import { useMemo, useState } from 'react';
import { Search, Star, Trash2, SquareTerminal, History as HistoryIcon } from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import { toggleFavorite, deleteHistoryEntry, getHistory, errorMessage } from '../api/client';
import { toast } from '../stores/toastStore';
import { timeAgo } from '../lib/engines';

type Filter = 'all' | 'saved' | 'failed';

export function HistoryView() {
  const { history, setHistory, activeConnection, setQueryText, setView } = useAppStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  const list = useMemo(() => history.filter((e) =>
    (filter === 'all' || (filter === 'saved' ? e.is_favorite : e.status !== 'success')) &&
    (e.query_text.toLowerCase().includes(q.toLowerCase()) || (e.nl_prompt || '').toLowerCase().includes(q.toLowerCase())),
  ), [history, filter, q]);

  if (!activeConnection) {
    return <div className="flex h-full items-center justify-center text-[13px] text-ink-muted">Pick a database to see its query history.</div>;
  }

  const refresh = () => getHistory({ connection_id: activeConnection.id, limit: 100 }).then(setHistory).catch(() => {});
  const open = (text: string) => { setQueryText(text); setView('console'); };
  const failed = history.filter((e) => e.status !== 'success').length;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1100px] px-8 py-8">
        <h1 className="font-display text-[22px] font-medium tracking-[-0.02em] text-ink">Query history</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Everything run against <span className="text-ink-2">{activeConnection.name}</span>. Star queries you reuse.</p>

        <div className="card mt-6 overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <label className="flex h-8 w-72 items-center gap-2 rounded-[8px] border border-line bg-subtle px-2.5 text-ink-faint focus-within:border-accent">
              <Search size={13} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search queries" className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-faint" />
            </label>
            <div className="seg">
              <button data-active={filter === 'all'} onClick={() => setFilter('all')}>All <span className="text-ink-faint tnum">{history.length}</span></button>
              <button data-active={filter === 'saved'} onClick={() => setFilter('saved')}>Starred</button>
              <button data-active={filter === 'failed'} onClick={() => setFilter('failed')}>Failed <span className="text-ink-faint tnum">{failed}</span></button>
            </div>
          </div>

          {list.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-ink-faint">
              <HistoryIcon size={24} strokeWidth={1.4} />
              <p className="mt-2 text-[12.5px]">{history.length ? 'Nothing matches this filter.' : 'No queries yet. Run one from the console.'}</p>
            </div>
          ) : (
            <ul>
              {list.map((e) => (
                <li key={e.id} onClick={() => open(e.query_text)} className="group flex cursor-pointer items-start gap-3 border-t border-line px-4 py-3 first:border-t-0 hover:bg-subtle">
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${e.status === 'success' ? 'bg-pos' : 'bg-neg'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[12px] text-ink">{e.query_text.replace(/\s+/g, ' ')}</p>
                    {e.nl_prompt && <p className="mt-0.5 truncate text-[12px] text-ink-muted">“{e.nl_prompt}”</p>}
                    <div className="mt-1 flex items-center gap-3 text-[11.5px] text-ink-faint tnum">
                      <span>{e.query_type === 'nlp_generated' ? 'Described' : 'Typed'}</span>
                      {e.row_count != null && <span>{e.row_count} rows</span>}
                      {e.execution_ms != null && <span>{e.execution_ms} ms</span>}
                      {e.error_message && <span className="truncate text-neg">{e.error_message}</span>}
                    </div>
                  </div>
                  <span className="shrink-0 pt-0.5 text-[11.5px] text-ink-faint">{timeAgo(e.created_at)}</span>
                  <div className="flex shrink-0 items-center gap-0.5" onClick={(ev) => ev.stopPropagation()}>
                    <button className="icon-btn opacity-0 group-hover:opacity-100" title="Open in console" onClick={() => open(e.query_text)}><SquareTerminal size={13} /></button>
                    <button className={`icon-btn ${e.is_favorite ? '' : 'opacity-0 group-hover:opacity-100'}`} title="Star" onClick={() => toggleFavorite(e.id).then(refresh).catch((err) => toast.error("Couldn't update the entry", errorMessage(err)))}>
                      <Star size={13} className={e.is_favorite ? 'fill-[#d99a14] text-[#d99a14]' : ''} />
                    </button>
                    <button className="icon-btn opacity-0 hover:!text-neg group-hover:opacity-100" title="Delete" onClick={() => deleteHistoryEntry(e.id).then(refresh).catch((err) => toast.error("Couldn't delete the entry", errorMessage(err)))}><Trash2 size={13} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
