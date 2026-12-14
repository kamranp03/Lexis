import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Plus, Workflow, SquareTerminal, MoreHorizontal, Pencil, Activity, Trash2,
  RefreshCw, Loader2, CheckCircle2, XCircle, CircleDashed,
} from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import { deleteConnection, getConnections, getDrivers, testConnection, type Connection, type Drivers } from '../api/client';
import { ENGINES, engine, hostLabel, timeAgo, type EngineId } from '../lib/engines';
import { EngineTile } from '../components/brand/EngineTile';

type Health = 'idle' | 'checking' | 'ok' | 'fail';
// Survives view switches so we don't re-ping every database each time.
const healthCache = new Map<number, { state: Health; message?: string }>();
const snapshot = () => Object.fromEntries(healthCache) as Record<number, { state: Health; message?: string }>;

export function DatabasesView() {
  const { connections, setConnections, activeConnection, setActiveConnection, setView, setShowConnectionModal, setEditingConnection, setQueryText } = useAppStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | EngineId>('all');
  const [health, setHealth] = useState(snapshot);
  const [drivers, setDrivers] = useState<Drivers | null>(null);

  useEffect(() => { getDrivers().then(setDrivers).catch(() => {}); }, []);

  const check = async (ids: number[]) => {
    const mark = (id: number, v: { state: Health; message?: string }) => {
      healthCache.set(id, v);
      setHealth(snapshot());
    };
    ids.forEach((id) => mark(id, { state: 'checking' }));
    const queue = [...ids];
    const worker = async () => {
      while (queue.length) {
        const id = queue.shift()!;
        try {
          const r = await testConnection(id);
          mark(id, { state: r.success ? 'ok' : 'fail', message: r.message });
        } catch (e) {
          mark(id, { state: 'fail', message: e instanceof Error ? e.message : 'Unreachable' });
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  };

  // First visit: check everything we haven't checked yet.
  useEffect(() => {
    const pending = connections.filter((c) => !healthCache.has(c.id)).map((c) => c.id);
    if (pending.length) check(pending);
  }, [connections]);

  const list = useMemo(() => connections.filter((c) =>
    (filter === 'all' || c.db_type === filter) &&
    (c.name.toLowerCase().includes(q.toLowerCase()) || (c.config.database || '').toLowerCase().includes(q.toLowerCase())),
  ), [connections, q, filter]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    connections.forEach((c) => { m[c.db_type] = (m[c.db_type] || 0) + 1; });
    return m;
  }, [connections]);

  const online = connections.filter((c) => health[c.id]?.state === 'ok').length;
  const checked = connections.filter((c) => ['ok', 'fail'].includes(health[c.id]?.state)).length;
  const lastUsed = connections.map((c) => c.last_used).filter(Boolean).sort().pop();

  const open = (c: Connection, v: 'schema' | 'console') => {
    if (activeConnection?.id !== c.id) { setActiveConnection(c); setQueryText(''); }
    setView(v);
  };

  const remove = async (c: Connection) => {
    await deleteConnection(c.id);
    healthCache.delete(c.id);
    setConnections(await getConnections());
    if (activeConnection?.id === c.id) setActiveConnection(null);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1180px] px-8 py-8">
        <div className="mb-6 flex items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-[26px] font-medium tracking-[-0.02em] text-ink">Databases</h1>
            <p className="mt-1 text-[13px] text-ink-muted">Every connection in this workspace, across engines. Open one to explore its schema or run queries.</p>
          </div>
          <button className="btn btn-outline" onClick={() => check(connections.map((c) => c.id))} disabled={!connections.length}>
            <RefreshCw size={13} /> Check all
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Connections" value={connections.length} hint={`${Object.keys(counts).length} engine${Object.keys(counts).length === 1 ? '' : 's'}`} />
          <Stat label="Reachable" value={checked ? `${online} / ${connections.length}` : '—'} hint={checked ? (online === connections.length ? 'All responding' : `${checked - online} not responding`) : 'Not checked yet'} tone={checked && online < checked ? 'neg' : 'pos'} />
          <Stat label="Drivers available" value={drivers ? `${Object.values(drivers).filter(Boolean).length} / 4` : '—'} hint="On the Lexis server" />
          <Stat label="Last activity" value={timeAgo(lastUsed)} hint={lastUsed ? new Date(lastUsed).toLocaleString() : 'No queries yet'} />
        </div>

        {/* Engine mix + drivers */}
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.6fr_1fr]">
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[13px] font-medium text-ink">Engine mix</h2>
              <span className="text-[11.5px] text-ink-faint">{connections.length} total</span>
            </div>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
              {(Object.keys(ENGINES) as EngineId[]).map((id) => counts[id] ? (
                <div key={id} style={{ width: `${(counts[id] / connections.length) * 100}%`, background: ENGINES[id].color }} className="border-r-2 border-surface last:border-r-0" />
              ) : null)}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(ENGINES) as EngineId[]).map((id) => (
                <button key={id} onClick={() => setFilter(filter === id ? 'all' : id)} className={`flex items-center gap-2.5 rounded-[8px] border px-2.5 py-2 text-left transition-colors ${filter === id ? 'border-accent bg-accent-soft' : 'border-line hover:bg-subtle'}`}>
                  <EngineTile id={id} size={26} />
                  <span>
                    <span className="block text-[12px] text-ink-2">{ENGINES[id].label}</span>
                    <span className="block text-[11px] text-ink-faint tnum">{counts[id] || 0} connected</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="card p-5">
            <h2 className="mb-3 text-[13px] font-medium text-ink">Drivers</h2>
            <ul className="space-y-2">
              {(Object.keys(ENGINES) as EngineId[]).map((id) => {
                const ok = drivers?.[id];
                return (
                  <li key={id} className="flex items-center gap-2.5 text-[12.5px]">
                    <span className="w-24 text-ink-2">{ENGINES[id].label}</span>
                    <span className="h-px flex-1 border-t border-dashed border-line-strong" />
                    {drivers == null ? <span className="text-ink-faint">…</span>
                      : ok ? <span className="flex items-center gap-1 text-pos"><CheckCircle2 size={13} /> Installed</span>
                      : <span className="flex items-center gap-1 text-ink-faint"><CircleDashed size={13} /> Missing</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* List */}
        <div className="card mt-6 overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
            <label className="flex h-8 w-64 items-center gap-2 rounded-[8px] border border-line bg-subtle px-2.5 text-ink-faint focus-within:border-accent">
              <Search size={13} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or database" className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-faint" />
            </label>
            <div className="seg">
              <button data-active={filter === 'all'} onClick={() => setFilter('all')}>All</button>
              {(Object.keys(ENGINES) as EngineId[]).map((id) => (
                <button key={id} data-active={filter === id} onClick={() => setFilter(id)}>{ENGINES[id].label}</button>
              ))}
            </div>
            <button className="btn btn-dark ml-auto" onClick={() => setShowConnectionModal(true)}>
              <Plus size={14} /> New connection
            </button>
          </div>

          {connections.length === 0 ? (
            <EmptyState onAdd={() => setShowConnectionModal(true)} />
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="text-[11.5px] text-ink-faint">
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Engine</th>
                  <th className="px-4 py-2.5 font-medium">Host</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Last used</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <Row
                    key={c.id}
                    c={c}
                    active={activeConnection?.id === c.id}
                    health={health[c.id]}
                    onOpen={(v) => open(c, v)}
                    onEdit={() => { setEditingConnection(c); setShowConnectionModal(true); }}
                    onTest={() => check([c.id])}
                    onDelete={() => remove(c)}
                  />
                ))}
                {list.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-[12.5px] text-ink-faint">No databases match this filter.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint: string; tone?: 'pos' | 'neg' }) {
  return (
    <div className="card px-4 py-3.5">
      <div className="text-[12px] text-ink-muted">{label}</div>
      <div className="mt-1.5 font-display text-[22px] font-medium tracking-[-0.02em] text-ink tnum">{value}</div>
      <div className={`mt-0.5 truncate text-[11.5px] ${tone === 'neg' ? 'text-neg' : 'text-ink-faint'}`}>{hint}</div>
    </div>
  );
}

function StatusPill({ h }: { h?: { state: Health; message?: string } }) {
  const state = h?.state ?? 'idle';
  const map = {
    idle: { cls: 'text-ink-faint bg-muted', icon: <CircleDashed size={11} />, text: 'Unknown' },
    checking: { cls: 'text-ink-muted bg-muted', icon: <Loader2 size={11} className="animate-spin" />, text: 'Checking' },
    ok: { cls: 'text-pos bg-pos-bg', icon: <CheckCircle2 size={11} />, text: 'Online' },
    fail: { cls: 'text-neg bg-neg-bg', icon: <XCircle size={11} />, text: 'Unreachable' },
  }[state];
  return (
    <span title={h?.message} className={`inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-[11.5px] font-medium ${map.cls}`}>
      {map.icon}{map.text}
    </span>
  );
}

function Row({ c, active, health, onOpen, onEdit, onTest, onDelete }: {
  c: Connection; active: boolean; health?: { state: Health; message?: string };
  onOpen: (v: 'schema' | 'console') => void; onEdit: () => void; onTest: () => void; onDelete: () => void;
}) {
  // Menu position on screen (fixed), so the table card can't clip it; null = closed.
  const [menu, setMenu] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLTableCellElement>(null);

  const openMenu = (button: HTMLElement) => {
    if (menu) { setMenu(null); return; }
    const r = button.getBoundingClientRect();
    const right = window.innerWidth - r.right;
    // Not enough room below → open upward
    setMenu(window.innerHeight - r.bottom < 150 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => { setMenu(null); setConfirm(false); };
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true); // a fixed menu would float away from its row
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  return (
    <tr onClick={() => onOpen('schema')} className="group cursor-pointer border-t border-line text-[12.5px] hover:bg-subtle">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <EngineTile id={c.db_type} size={30} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium text-ink">
              <span className="truncate">{c.name}</span>
              {active && <span className="rounded-[4px] bg-accent-soft px-1.5 py-px text-[10.5px] font-medium text-accent">Active</span>}
            </div>
            <div className="truncate text-[11.5px] text-ink-faint">{c.config.database || (c.config.uri ? 'via connection URI' : 'default database')}</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-ink-muted">{engine(c.db_type).label}<span className="ml-1.5 text-ink-faint">· {engine(c.db_type).kind}</span></td>
      <td className="px-4 py-3 font-mono text-[11.5px] text-ink-muted">{hostLabel(c.config)}</td>
      <td className="px-4 py-3"><StatusPill h={health} /></td>
      <td className="px-4 py-3 text-ink-muted tnum">{timeAgo(c.last_used)}</td>
      <td ref={ref} className="relative px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          <button className="btn btn-ghost btn-sm" onClick={() => onOpen('schema')}><Workflow size={13} /> Schema</button>
          <button className="btn btn-ghost btn-sm" onClick={() => onOpen('console')}><SquareTerminal size={13} /> Query</button>
          <button className="icon-btn" data-active={!!menu} onClick={(e) => openMenu(e.currentTarget)} aria-label="More actions"><MoreHorizontal size={15} /></button>
        </div>
        {menu && (
          <div className="fixed z-50 w-48 rounded-[10px] border border-line bg-surface p-1 shadow-e3" style={menu}>
            <MenuItem icon={<Pencil size={13} />} onClick={() => { setMenu(null); onEdit(); }}>Edit connection</MenuItem>
            <MenuItem icon={<Activity size={13} />} onClick={() => { setMenu(null); onTest(); }}>Test connection</MenuItem>
            <div className="my-1 h-px bg-line" />
            <MenuItem danger icon={<Trash2 size={13} />} onClick={() => { if (confirm) { setMenu(null); onDelete(); } else setConfirm(true); }}>
              {confirm ? 'Click again to delete' : 'Delete'}
            </MenuItem>
          </div>
        )}
      </td>
    </tr>
  );
}

function MenuItem({ icon, children, onClick, danger }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-[12.5px] ${danger ? 'text-neg hover:bg-neg-bg' : 'text-ink-2 hover:bg-hover'}`}>
      <span className={danger ? '' : 'text-ink-muted'}>{icon}</span>{children}
    </button>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-5 flex -space-x-1.5">
        {(Object.keys(ENGINES) as EngineId[]).map((id) => <span key={id} className="rounded-[9px] bg-surface p-0.5"><EngineTile id={id} size={36} /></span>)}
      </div>
      <h3 className="font-display text-[17px] font-medium text-ink">Connect your first database</h3>
      <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-ink-muted">PostgreSQL, MySQL, MongoDB and Oracle all live side by side. Use host details or paste a connection URI.</p>
      <button className="btn btn-primary btn-lg mt-5" onClick={onAdd}><Plus size={15} /> Add database</button>
    </div>
  );
}
