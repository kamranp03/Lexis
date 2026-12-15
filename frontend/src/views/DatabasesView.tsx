import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Search, Plus, Workflow, SquareTerminal, MoreHorizontal, Pencil, Activity, Trash2, RefreshCw, Loader2,
  Database, CircleCheck, History, Clock3, ChevronRight, Cpu, PlugZap, MessageSquareText, Check,
} from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import { toast } from '../stores/toastStore';
import { AI_CHOSEN_KEY } from './AISettingsView';
import {
  deleteConnection, errorMessage, getConnections, getHistory, testConnection, type Connection, type HistoryEntry,
} from '../api/client';
import { ENGINES, engine, hostLabel, timeAgo, type EngineId } from '../lib/engines';
import { ConnectionTile } from '../components/brand/ProviderLogo';
import { CLOUD_PROVIDERS, guessProvider } from '../components/connections/cloudProviders';

type Health = 'idle' | 'checking' | 'ok' | 'fail';
type HealthInfo = { state: Health; message?: string };
// Survives view switches so we don't re-ping every database each time.
const healthCache = new Map<number, HealthInfo>();
const snapshot = () => Object.fromEntries(healthCache) as Record<number, HealthInfo>;

const SETUP_DISMISSED_KEY = 'lexis-setup-dismissed';
const ACTIVITY_DAYS = 14;

/** "Supabase · PostgreSQL" for recognised cloud hosts, else just the engine. */
function sourceLabel(c: Connection) {
  const target = c.config.uri || (c.config.host ? `db://${c.config.host}` : '');
  const provider = target ? guessProvider(target) : 'other';
  const eng = engine(c.db_type).label;
  return provider === 'other' ? eng : `${CLOUD_PROVIDERS.find((p) => p.id === provider)!.label} · ${eng}`;
}

export function DatabasesView() {
  const {
    connections, setConnections, activeConnection, setActiveConnection, setView,
    setShowConnectionModal, setEditingConnection, setQueryText, appMode,
  } = useAppStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | EngineId>('all');
  const [health, setHealth] = useState(snapshot);
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [setupDismissed, setSetupDismissed] = useState(() => localStorage.getItem(SETUP_DISMISSED_KEY) === '1');
  const tableRef = useRef<HTMLDivElement>(null);

  useEffect(() => { getHistory({ limit: 500 }).then(setHistory).catch(() => setHistory([])); }, []);

  const check = async (ids: number[]) => {
    const mark = (id: number, v: HealthInfo) => { healthCache.set(id, v); setHealth(snapshot()); };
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

  const engineIds = useMemo(
    () => (Object.keys(ENGINES) as EngineId[]).filter((id) => connections.some((c) => c.db_type === id)),
    [connections],
  );
  const list = useMemo(() => connections.filter((c) =>
    (filter === 'all' || c.db_type === filter) &&
    (c.name.toLowerCase().includes(q.toLowerCase()) || (c.config.database || '').toLowerCase().includes(q.toLowerCase())),
  ), [connections, q, filter]);

  const online = connections.filter((c) => health[c.id]?.state === 'ok').length;
  const failing = connections.filter((c) => health[c.id]?.state === 'fail').length;
  const checking = connections.some((c) => health[c.id]?.state === 'checking');
  const lastUsed = connections.map((c) => c.last_used).filter(Boolean).sort().pop();

  const activity = useMemo(() => dailyCounts(history ?? [], ACTIVITY_DAYS), [history]);
  const queriesInRange = activity.reduce((n, d) => n + d.count, 0);

  const open = (c: Connection, v: 'schema' | 'console') => {
    if (activeConnection?.id !== c.id) { setActiveConnection(c); setQueryText(''); }
    setView(v);
  };

  const remove = async (c: Connection) => {
    try {
      await deleteConnection(c.id);
      healthCache.delete(c.id);
      setConnections(await getConnections());
      if (activeConnection?.id === c.id) setActiveConnection(null);
      toast.success(`Removed ${c.name}`, 'The database itself was not touched.');
    } catch (e) { toast.error(`Couldn't remove ${c.name}`, errorMessage(e)); }
  };

  const aiChosen = !!localStorage.getItem(AI_CHOSEN_KEY);
  const dismissSetup = () => { localStorage.setItem(SETUP_DISMISSED_KEY, '1'); setSetupDismissed(true); };
  const addDatabase = () => setShowConnectionModal(true);
  const needConnection = (v: 'schema' | 'console') => () => {
    if (!activeConnection && connections[0]) setActiveConnection(connections[0]);
    if (connections.length) setView(v); else addDatabase();
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1180px] px-8 py-7">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">Databases</h1>
            <p className="mt-1 text-[13px] text-ink-muted">
              {appMode === 'web'
                ? 'Your cloud databases in one place. Check their status, explore schemas and query them.'
                : 'Every database on this computer and beyond. Check their status, explore schemas and query them.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn btn-outline" onClick={() => check(connections.map((c) => c.id))} disabled={!connections.length || checking}>
              {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Check status
            </button>
          </div>
        </div>

        {/* Getting started */}
        {!setupDismissed && (
          <section className="card mt-6 p-4">
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="text-[13px] font-semibold text-ink">Get started with Lexis</h2>
              <button className="text-[12px] font-medium text-accent hover:underline" onClick={dismissSetup}>Dismiss</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SetupCard step={1} icon={<PlugZap size={15} />} done={connections.length > 0} title="Connect a database"
                text={appMode === 'web' ? 'Paste a connection string from Supabase, Neon, Atlas or any cloud host.' : 'Add a local or cloud database with host details or a URI.'}
                onClick={addDatabase} />
              <SetupCard step={2} icon={<Cpu size={15} />} done={aiChosen} title="Choose your AI"
                text="Use Lexis Cloud AI, your own API key, or a private model on your computer."
                onClick={() => setView('ai')} />
              <SetupCard step={3} icon={<Workflow size={15} />} title="Explore the schema"
                text="See tables, columns and relationships as a diagram."
                onClick={needConnection('schema')} />
              <SetupCard step={4} icon={<MessageSquareText size={15} />} done={(history?.length ?? 0) > 0} title="Ask in plain English"
                text="Describe what you need; Lexis writes and runs the query."
                onClick={needConnection('console')} />
            </div>
          </section>
        )}

        {/* Metrics */}
        <section className="card mt-4 grid grid-cols-2 divide-line lg:grid-cols-4 lg:divide-x">
          <Metric icon={<Database size={15} />} label="Connections" value={connections.length}
            sub={engineIds.length ? engineIds.map((id) => ENGINES[id].label).join(', ') : 'None yet'} />
          <Metric icon={<CircleCheck size={15} />} label="Online"
            value={connections.length ? <>{online}<span className="text-ink-faint"> / {connections.length}</span></> : '—'}
            sub={checking ? 'Checking…' : failing ? `${failing} not responding` : connections.length ? 'All responding' : 'Nothing to check'}
            subTone={failing && !checking ? 'neg' : undefined} />
          <Metric icon={<History size={15} />} label="Queries" value={history ? queriesInRange : '—'} sub={`Last ${ACTIVITY_DAYS} days`} />
          <Metric icon={<Clock3 size={15} />} label="Last activity" value={timeAgo(lastUsed)}
            sub={lastUsed ? new Date(lastUsed).toLocaleString() : 'No queries yet'} />
        </section>

        {/* Activity + status */}
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
          <section className="card p-5">
            <PanelTitle title="Query activity" hint={`Queries per day · last ${ACTIVITY_DAYS} days`} />
            <ActivityChart days={activity} loading={history === null} />
          </section>

          <section className="card flex flex-col p-5">
            <PanelTitle title="Status" action={connections.length > 5 ? { label: 'View all', onClick: () => tableRef.current?.scrollIntoView({ behavior: 'smooth' }) } : undefined} />
            {connections.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-ink-faint">Add a database to see its status here.</p>
            ) : (
              <ul className="-mx-2 flex-1">
                {connections.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <button onClick={() => open(c, 'schema')} className="flex w-full items-center gap-3 rounded-[8px] px-2 py-2 text-left hover:bg-subtle">
                      <ConnectionTile c={c} size={26} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium text-ink">{c.name}</span>
                        <span className="block truncate text-[11.5px] text-ink-faint">{sourceLabel(c)}</span>
                      </span>
                      <StatusDot h={health[c.id]} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* All connections */}
        <section ref={tableRef} className="card mt-4 overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
            <h2 className="mr-1 text-[13px] font-semibold text-ink">All databases</h2>
            <label className="flex h-8 w-60 items-center gap-2 rounded-[8px] border border-line bg-subtle px-2.5 text-ink-faint focus-within:border-accent">
              <Search size={13} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-faint" />
            </label>
            {engineIds.length > 1 && (
              <div className="seg">
                <button data-active={filter === 'all'} onClick={() => setFilter('all')}>All</button>
                {engineIds.map((id) => (
                  <button key={id} data-active={filter === id} onClick={() => setFilter(id)}>{ENGINES[id].label}</button>
                ))}
              </div>
            )}
          </div>

          {connections.length === 0 ? (
            <EmptyState isWeb={appMode === 'web'} onAdd={addDatabase} />
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-subtle text-[11.5px] text-ink-faint">
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Source</th>
                  <th className="px-4 py-2 font-medium">Host</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Last used</th>
                  <th className="px-4 py-2" />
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
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-[12.5px] text-ink-faint">No databases match this search.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function IconChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-line bg-subtle text-ink-muted">{children}</span>;
}

/** Numbered first-run step; turns into a check once done. */
function SetupCard({ step, icon, title, text, done, onClick }: {
  step: number; icon: ReactNode; title: string; text: string; done?: boolean; onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="group flex flex-col rounded-[10px] border border-line bg-surface p-3.5 text-left transition-colors hover:border-line-strong hover:bg-subtle">
      <div className="flex items-center justify-between">
        <IconChip>{icon}</IconChip>
        {done
          ? <span className="inline-flex items-center gap-1 rounded-full bg-pos-bg px-2 py-0.5 text-[11px] font-medium text-pos"><Check size={11} /> Done</span>
          : <span className="text-[11.5px] text-ink-faint tnum">Step {step}</span>}
      </div>
      <div className={`mt-3 text-[13px] font-semibold ${done ? 'text-ink-muted' : 'text-ink'}`}>{title}</div>
      <div className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">{text}</div>
      {!done && <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-ink">Start <ChevronRight size={13} className="transition-transform group-hover:translate-x-0.5" /></span>}
    </button>
  );
}

function Metric({ icon, label, value, sub, subTone }: {
  icon: ReactNode; label: string; value: ReactNode; sub: string; subTone?: 'neg';
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <IconChip>{icon}</IconChip>
      <div className="min-w-0">
        <div className="text-[12px] text-ink-muted">{label}</div>
        <div className="font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink tnum">{value}</div>
        <div className={`truncate text-[11.5px] ${subTone === 'neg' ? 'text-neg' : 'text-ink-faint'}`}>{sub}</div>
      </div>
    </div>
  );
}

function PanelTitle({ title, hint, action }: { title: string; hint?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <div>
        <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-[11.5px] text-ink-faint">{hint}</p>}
      </div>
      {action && <button className="text-[12px] font-medium text-accent hover:underline" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}

// ---------------------------------------------------------------------------
type Day = { date: Date; count: number; failed: number };

function dailyCounts(entries: HistoryEntry[], days: number): Day[] {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  const out: Day[] = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { date: d, count: 0, failed: 0 };
  });
  for (const e of entries) {
    const t = new Date(e.created_at.endsWith('Z') || e.created_at.includes('+') ? e.created_at : `${e.created_at}Z`);
    const i = Math.floor((t.getTime() - start.getTime()) / 86_400_000);
    if (i >= 0 && i < days) {
      out[i].count += 1;
      if (e.status !== 'success') out[i].failed += 1;
    }
  }
  return out;
}

function ActivityChart({ days, loading }: { days: Day[]; loading: boolean }) {
  const max = Math.max(4, ...days.map((d) => d.count));
  const top = Math.ceil(max / 4) * 4; // round axis to a multiple of 4 → whole-number gridlines
  const total = days.reduce((n, d) => n + d.count, 0);

  return (
    <div>
      <div className="relative h-[168px] pl-7">
        {/* Gridlines + y labels */}
        {[1, 0.75, 0.5, 0.25, 0].map((f) => (
          <div key={f} className="absolute left-7 right-0 border-t border-dashed border-line" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -left-7 -translate-y-1/2 text-[10.5px] text-ink-faint tnum">{Math.round(top * f)}</span>
          </div>
        ))}
        {/* Bars */}
        <div className="absolute inset-0 left-7 flex items-end gap-[6px]">
          {days.map((d) => (
            <div key={d.date.toISOString()} className="group relative flex h-full flex-1 items-end">
              <div className="w-full overflow-hidden rounded-t-[4px] bg-[#bfdbfe] transition-colors group-hover:bg-[#93c5fd] dark:bg-[#2563eb]/45 dark:group-hover:bg-[#2563eb]/70" style={{ height: `${(d.count / top) * 100}%` }}>
                {d.failed > 0 && <div className="w-full bg-[#fca5a5] dark:bg-[#f87171]/60" style={{ height: `${(d.failed / d.count) * 100}%` }} />}
              </div>
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-[6px] bg-ink px-2 py-1 text-[11px] text-surface group-hover:block">
                {d.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: {d.count} {d.count === 1 ? 'query' : 'queries'}{d.failed ? `, ${d.failed} failed` : ''}
              </div>
            </div>
          ))}
        </div>
        {!loading && total === 0 && (
          <div className="absolute inset-0 left-7 flex items-center justify-center">
            <span className="rounded-full bg-surface px-3 py-1 text-[12px] text-ink-faint">No queries yet: open a database and run one</span>
          </div>
        )}
      </div>
      {/* X labels: every other day */}
      <div className="mt-2 flex gap-[6px] pl-7">
        {days.map((d, i) => (
          <span key={i} className="flex-1 text-center text-[10.5px] text-ink-faint">
            {i % 2 === days.length % 2 ? '' : d.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-4 text-[11.5px] text-ink-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-[#93c5fd]" /> Queries</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-[#fca5a5]" /> Failed</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
const STATUS: Record<Health, { dot: string; text: string; label: string }> = {
  idle: { dot: 'bg-ink-faint', text: 'text-ink-faint', label: 'Unknown' },
  checking: { dot: 'bg-ink-faint animate-pulse', text: 'text-ink-muted', label: 'Checking' },
  ok: { dot: 'bg-pos', text: 'text-pos', label: 'Online' },
  fail: { dot: 'bg-neg', text: 'text-neg', label: 'Unreachable' },
};

function StatusDot({ h }: { h?: HealthInfo }) {
  const s = STATUS[h?.state ?? 'idle'];
  return (
    <span title={h?.message} className={`inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium ${s.text}`}>
      <span className={`h-[7px] w-[7px] rounded-full ${s.dot}`} />{s.label}
    </span>
  );
}

function Row({ c, active, health, onOpen, onEdit, onTest, onDelete }: {
  c: Connection; active: boolean; health?: HealthInfo;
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
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true); // a fixed menu would float away from its row
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  return (
    <tr onClick={() => onOpen('schema')} className="group cursor-pointer border-t border-line text-[12.5px] hover:bg-subtle">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <ConnectionTile c={c} size={30} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium text-ink">
              <span className="truncate">{c.name}</span>
              {active && <span className="rounded-[4px] bg-accent-soft px-1.5 py-px text-[10.5px] font-medium text-accent">Active</span>}
            </div>
            <div className="truncate text-[11.5px] text-ink-faint">{c.config.database || (c.config.uri ? 'via connection string' : 'default database')}</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-ink-muted">{sourceLabel(c)}</td>
      <td className="max-w-[220px] truncate px-4 py-3 font-mono text-[11.5px] text-ink-muted">{hostLabel(c.config)}</td>
      <td className="px-4 py-3"><StatusDot h={health} /></td>
      <td className="px-4 py-3 text-ink-muted tnum">{timeAgo(c.last_used)}</td>
      <td ref={ref} className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          <button className="btn btn-ghost btn-sm" onClick={() => onOpen('schema')}><Workflow size={13} /> Schema</button>
          <button className="btn btn-ghost btn-sm" onClick={() => onOpen('console')}><SquareTerminal size={13} /> Query</button>
          <button className="icon-btn" data-active={!!menu} onClick={(e) => openMenu(e.currentTarget)} aria-label="More actions"><MoreHorizontal size={15} /></button>
        </div>
        {menu && (
          <div className="fixed z-50 w-48 rounded-[10px] border border-line bg-surface p-1 shadow-e3" style={menu}>
            <MenuItem icon={<Pencil size={13} />} onClick={() => { setMenu(null); onEdit(); }}>Edit connection</MenuItem>
            <MenuItem icon={<Activity size={13} />} onClick={() => { setMenu(null); onTest(); }}>Check status</MenuItem>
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

function MenuItem({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-[12.5px] ${danger ? 'text-neg hover:bg-neg-bg' : 'text-ink-2 hover:bg-hover'}`}>
      <span className={danger ? '' : 'text-ink-muted'}>{icon}</span>{children}
    </button>
  );
}

function EmptyState({ isWeb, onAdd }: { isWeb: boolean; onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-line bg-subtle text-ink-muted"><Database size={18} /></span>
      <h3 className="mt-4 text-[15px] font-semibold text-ink">No databases yet</h3>
      <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-ink-muted">
        {isWeb
          ? 'Paste a connection string from Supabase, Neon, MongoDB Atlas, PlanetScale or any cloud host.'
          : 'Connect PostgreSQL, MySQL, MongoDB or Oracle: on this computer, your network or the cloud.'}
      </p>
      <button className="btn btn-dark mt-5" onClick={onAdd}><Plus size={14} /> Add database</button>
    </div>
  );
}
