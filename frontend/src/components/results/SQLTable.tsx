import { useState, useMemo } from 'react';
import { ArrowUp, ArrowDown, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import type { QueryResult } from '../../api/client';

const PAGE_SIZE = 100;

function cell(v: unknown) {
  if (v === null || v === undefined) return <span className="italic text-ink-faint">NULL</span>;
  if (typeof v === 'boolean') return <span className="font-mono text-[11.5px] text-ink-muted">{String(v)}</span>;
  if (typeof v === 'object') return <span className="font-mono text-[11.5px] text-ink-muted">{JSON.stringify(v)}</span>;
  return String(v);
}

export function SQLTable({ result }: { result: QueryResult }) {
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('');

  const columns = result.columns || [];
  const rows = useMemo(() => result.rows || [], [result.rows]);

  const filtered = useMemo(() => {
    if (!filter) return rows;
    const q = filter.toLowerCase();
    return rows.filter((row) => Object.values(row).some((v) => String(v).toLowerCase().includes(q)));
  }, [rows, filter]);

  const sorted = useMemo(() => {
    if (!sortCol) return filtered;
    return [...filtered].sort((a, b) => {
      const cmp = String(a[sortCol] ?? '').localeCompare(String(b[sortCol] ?? ''), undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortCol, sortDir]);

  const paged = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortCol(col); setSortDir('asc'); }
  };

  if (columns.length === 0) {
    return <div className="p-4 text-[12.5px] text-ink-muted">Statement executed. {result.row_count} row(s) affected.</div>;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-line px-3 py-2">
        <label className="flex h-7 w-56 items-center gap-2 rounded-[6px] border border-line bg-subtle px-2 text-ink-faint focus-within:border-accent">
          <Search size={12} />
          <input value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }} placeholder="Filter rows" className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-ink-faint" />
        </label>
        <span className="text-[11.5px] text-ink-faint tnum">{sorted.length} of {rows.length} rows · {columns.length} columns</span>

        {totalPages > 1 && (
          <div className="ml-auto flex items-center gap-1">
            <button className="icon-btn h-7 w-7" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={14} /></button>
            <span className="text-[11.5px] text-ink-muted tnum">{page + 1} / {totalPages}</span>
            <button className="icon-btn h-7 w-7" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={14} /></button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead className="sticky top-0 z-10 bg-subtle">
            <tr>
              <th className="w-10 border-b border-r border-line px-2 py-2 text-right text-[11px] font-normal text-ink-faint">#</th>
              {columns.map((col) => (
                <th key={col} onClick={() => toggleSort(col)} className="cursor-pointer select-none whitespace-nowrap border-b border-r border-line px-3 py-2 text-left text-[12px] font-medium text-ink-muted last:border-r-0 hover:bg-hover">
                  <span className="flex items-center gap-1">
                    {col}
                    {sortCol === col && (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.map((row, i) => (
              <tr key={i} className="hover:bg-subtle">
                <td className="border-b border-r border-line px-2 py-1.5 text-right text-[11px] text-ink-faint tnum">{page * PAGE_SIZE + i + 1}</td>
                {columns.map((col) => (
                  <td key={col} className="max-w-xs truncate whitespace-nowrap border-b border-r border-line px-3 py-1.5 text-ink-2 last:border-r-0">{cell(row[col])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
