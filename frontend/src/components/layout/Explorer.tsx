import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Search, Table2, Columns3, ListTree, KeyRound, Link2,
  Plus, Check, Settings2, Loader2, RefreshCw,
} from 'lucide-react';
import { useAppStore, ensureTableDetail } from '../../stores/appStore';
import { getTables } from '../../api/client';
import { engine, hostLabel, selectQuery } from '../../lib/engines';
import { EngineTile } from '../../components/brand/EngineTile';
import { LogoMark } from '../../components/brand/Logo';
import { primaryColumns, foreignColumns, shortType } from '../../lib/schema';

export function Explorer() {
  const { activeConnection, tables, tablesLoading } = useAppStore();
  const [q, setQ] = useState('');
  const [rootOpen, setRootOpen] = useState(true);

  const filtered = useMemo(
    () => tables.filter((t) => t.name.toLowerCase().includes(q.toLowerCase())),
    [tables, q],
  );

  const isMongo = activeConnection?.db_type === 'mongodb';

  const refresh = () => {
    if (!activeConnection) return;
    const st = useAppStore.getState();
    st.setTablesLoading(true);
    getTables(activeConnection.id).then(st.setTables).catch(() => st.setTables([])).finally(() => st.setTablesLoading(false));
  };

  return (
    <aside className="flex w-[264px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="p-3 pb-2">
        <ConnectionSwitcher />
      </div>

      <div className="px-3 pb-2">
        <label className="flex h-8 items-center gap-2 rounded-[8px] border border-line bg-subtle px-2.5 text-ink-faint focus-within:border-accent">
          <Search size={13} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isMongo ? 'Search collections' : 'Search tables'}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-faint"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!activeConnection ? (
          <EmptyNote>Choose a database above to browse its schema.</EmptyNote>
        ) : (
          <>
            <div className="group flex items-center">
              <button
                onClick={() => setRootOpen(!rootOpen)}
                className="flex h-7 flex-1 items-center gap-1.5 rounded-[6px] px-1.5 text-[12.5px] font-medium text-ink hover:bg-hover"
              >
                <Chevron open={rootOpen} />
                <Table2 size={14} className="text-[#d99a14]" />
                {isMongo ? 'Collections' : 'Tables'}
                <span className="ml-auto pr-1 text-[11px] font-normal text-ink-faint tnum">{tables.length}</span>
              </button>
              <button onClick={refresh} title="Refresh" className="icon-btn ml-0.5 h-7 w-7 opacity-0 group-hover:opacity-100">
                <RefreshCw size={12} />
              </button>
            </div>

            {rootOpen && (
              <div className="ml-[13px] border-l border-line pl-1.5">
                {tablesLoading && tables.length === 0 && (
                  <div className="flex items-center gap-2 px-2 py-2 text-[12px] text-ink-faint">
                    <LogoMark size={14} animated /> Reading schema…
                  </div>
                )}
                {!tablesLoading && tables.length === 0 && <EmptyNote>No tables found.</EmptyNote>}
                {filtered.map((t) => (
                  <TableNode key={t.name} name={t.name} connId={activeConnection.id} dbType={activeConnection.db_type} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {activeConnection && (
        <div className="flex items-center gap-2 border-t border-line px-3 py-2.5 text-[11.5px] text-ink-faint">
          <span className="h-1.5 w-1.5 rounded-full bg-pos" />
          <span className="truncate">{hostLabel(activeConnection.config)}</span>
          <span className="ml-auto shrink-0">{engine(activeConnection.db_type).label}</span>
        </div>
      )}
    </aside>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <span className="flex w-3.5 shrink-0 justify-center text-ink-faint">
      {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
    </span>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-4 text-[12px] leading-relaxed text-ink-faint">{children}</p>;
}

function TableNode({ name, connId, dbType }: { name: string; connId: number; dbType: string }) {
  const [open, setOpen] = useState(false);
  const [colsOpen, setColsOpen] = useState(true);
  const [idxOpen, setIdxOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const detail = useAppStore((s) => s.tableDetails[name]);
  const focusTable = useAppStore((s) => s.focusTable);
  const { setFocusTable, setQueryText, setView } = useAppStore();

  const toggle = async () => {
    setFocusTable(name);
    if (!open && !detail) {
      setLoading(true);
      await ensureTableDetail(connId, name);
      setLoading(false);
    }
    setOpen(!open);
  };

  const openInConsole = () => {
    setQueryText(selectQuery(name, dbType));
    setView('console');
  };

  const pks = detail ? primaryColumns(detail) : new Set<string>();
  const fks = detail ? foreignColumns(detail) : new Map();
  const selected = focusTable === name;

  return (
    <div>
      <button
        onClick={toggle}
        onDoubleClick={openInConsole}
        title="Click to expand · double-click to query"
        className={`flex h-7 w-full items-center gap-1.5 rounded-[6px] px-1.5 text-[12.5px] ${
          selected ? 'bg-hover text-ink' : 'text-ink-2 hover:bg-hover'
        }`}
      >
        <Chevron open={open} />
        <Table2 size={13} className={selected ? 'text-accent' : 'text-ink-faint'} />
        <span className="truncate">{name}</span>
        {loading && <Loader2 size={11} className="ml-auto animate-spin text-ink-faint" />}
      </button>

      {open && detail && (
        <div className="ml-[13px] border-l border-line pl-1.5">
          <GroupRow open={colsOpen} onClick={() => setColsOpen(!colsOpen)} icon={<Columns3 size={13} className="text-[#2f9a64]" />} label={dbType === 'mongodb' ? 'Fields' : 'Columns'} count={detail.columns.length} />
          {colsOpen && (
            <div className="ml-[13px] border-l border-line pl-1.5">
              {detail.columns.map((c) => {
                const isPk = pks.has(c.name);
                const fk = fks.get(c.name);
                return (
                  <div key={c.name} className="flex h-[26px] items-center gap-1.5 rounded-[6px] px-1.5 text-[12px] text-ink-muted hover:bg-hover" title={fk ? `→ ${fk.table}.${fk.column}` : c.type}>
                    {isPk ? <KeyRound size={11} className="shrink-0 text-[#d99a14]" />
                      : fk ? <Link2 size={11} className="shrink-0 text-accent" />
                      : <span className="h-[11px] w-[11px] shrink-0 rounded-[3px] border border-line-strong" />}
                    <span className="truncate text-ink-2">{c.name}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10.5px] text-ink-faint">{shortType(c.type)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {detail.indexes.length > 0 && (
            <>
              <GroupRow open={idxOpen} onClick={() => setIdxOpen(!idxOpen)} icon={<ListTree size={13} className="text-accent" />} label="Indexes" count={detail.indexes.length} />
              {idxOpen && (
                <div className="ml-[13px] border-l border-line pl-1.5">
                  {detail.indexes.map((i) => (
                    <div key={i.name} className="flex h-[26px] items-center gap-1.5 px-1.5 text-[12px] text-ink-muted" title={i.definition}>
                      <span className="h-1 w-1 shrink-0 rounded-full bg-ink-faint" />
                      <span className="truncate">{i.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function GroupRow({ open, onClick, icon, label, count }: { open: boolean; onClick: () => void; icon: React.ReactNode; label: string; count: number }) {
  return (
    <button onClick={onClick} className="flex h-[26px] w-full items-center gap-1.5 rounded-[6px] px-1.5 text-[12px] text-ink-2 hover:bg-hover">
      <Chevron open={open} />
      {icon}
      {label}
      <span className="ml-auto text-[11px] text-ink-faint tnum">{count}</span>
    </button>
  );
}

/* ─── Connection switcher ─── */
export function ConnectionSwitcher() {
  const { connections, activeConnection, setActiveConnection, setShowConnectionModal, setView, setQueryText } = useAppStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex h-11 w-full items-center gap-2.5 rounded-[10px] border border-line bg-surface px-2 text-left shadow-e1 hover:border-line-strong"
      >
        {activeConnection ? <EngineTile id={activeConnection.db_type} size={28} /> : <span className="h-7 w-7 rounded-[7px] border border-dashed border-line-strong" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium text-ink">{activeConnection?.name ?? 'Select a database'}</span>
          <span className="block truncate text-[11px] text-ink-faint">
            {activeConnection ? `${engine(activeConnection.db_type).label} · ${activeConnection.config.database || hostLabel(activeConnection.config)}` : `${connections.length} saved`}
          </span>
        </span>
        <ChevronDown size={14} className="shrink-0 text-ink-faint" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-[10px] border border-line bg-surface shadow-e3">
          <div className="px-3 pb-1 pt-2.5 text-[11px] font-medium text-ink-faint">Databases</div>
          <div className="max-h-72 overflow-y-auto p-1">
            {connections.length === 0 && <p className="px-2 py-2 text-[12px] text-ink-faint">No databases yet.</p>}
            {connections.map((c) => (
              <button
                key={c.id}
                onClick={() => { setActiveConnection(c); setQueryText(''); setOpen(false); }}
                className="flex h-9 w-full items-center gap-2 rounded-[6px] px-2 text-left hover:bg-hover"
              >
                <EngineTile id={c.db_type} size={22} />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-2">{c.name}</span>
                {activeConnection?.id === c.id && <Check size={13} className="text-accent" />}
              </button>
            ))}
          </div>
          <div className="border-t border-line p-1">
            <button onClick={() => { setOpen(false); setShowConnectionModal(true); }} className="flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-[12.5px] text-ink-2 hover:bg-hover">
              <Plus size={14} className="text-ink-muted" /> New connection
            </button>
            <button onClick={() => { setOpen(false); setView('databases'); }} className="flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-[12.5px] text-ink-2 hover:bg-hover">
              <Settings2 size={14} className="text-ink-muted" /> Manage databases
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
