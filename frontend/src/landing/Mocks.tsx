import { Database, Workflow, SquareTerminal, History, Table2, KeyRound, Link2, ChevronDown, ChevronRight, Columns3, Play, CheckCircle2, Search, Plus } from 'lucide-react';
import { EngineTile } from '../components/brand/EngineTile';
import { LogoMark } from '../components/brand/Logo';

/* ─── Hero: overview card ─── */
const WEEK = [
  { d: 'Mon', v: 42 }, { d: 'Tue', v: 58 }, { d: 'Wed', v: 51 }, { d: 'Thu', v: 77 },
  { d: 'Fri', v: 64 }, { d: 'Sat', v: 28 }, { d: 'Sun', v: 35 },
];

export function OverviewCard() {
  const max = 80;
  return (
    <div className="w-[440px] rounded-[14px] border border-white/70 bg-surface/95 p-4 shadow-e3 backdrop-blur">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink">Workspace activity</span>
        <span className="text-[11px] text-accent">Last 7 days</span>
      </div>
      <div className="mt-3 flex gap-2">
        <FakeSelect label="Engine" value="All engines" />
        <FakeSelect label="Database" value="orders-prod" />
        <span className="ml-auto flex items-center gap-1.5 self-end pb-1.5 text-[11px] text-ink-muted"><span className="h-1.5 w-1.5 rounded-full bg-pos" /> All online</span>
      </div>
      <div className="mt-4 flex h-[150px] gap-2">
        <div className="flex flex-col justify-between pb-5 text-right text-[10px] text-ink-faint tnum">
          <span>80</span><span>40</span><span>0</span>
        </div>
        <div className="relative flex flex-1 items-end gap-2.5 border-l border-line pl-2.5 pb-5">
          {[0, 50, 100].map((t) => <span key={t} className="absolute left-0 right-0 border-t border-dashed border-line" style={{ bottom: `calc(${t}% * 0.84 + 20px)` }} />)}
          {WEEK.map((w, i) => (
            <div key={w.d} className="relative flex flex-1 flex-col items-center justify-end" style={{ height: '100%' }}>
              <div className="w-full rounded-t-[4px]" style={{ height: `${(w.v / max) * 100}%`, background: i === 3 ? '#60a5fa' : '#dbeafe' }} />
              <span className="absolute -bottom-5 text-[10px] text-ink-faint">{w.d}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex gap-4 border-t border-line pt-3 text-[10.5px] text-ink-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-[#60a5fa]" /> Peak day</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-[#dbeafe]" /> Queries run</span>
      </div>
    </div>
  );
}

function FakeSelect({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="mb-1 text-[10px] text-ink-faint">{label}</div>
      <div className="flex h-7 w-[118px] items-center justify-between rounded-[6px] border border-line bg-surface px-2 text-[11px] text-ink-2">
        {value}<ChevronDown size={11} className="text-ink-faint" />
      </div>
    </div>
  );
}

export function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[12px] border border-white/70 bg-surface/95 px-3.5 py-3 shadow-e3 backdrop-blur">
      <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-accent-soft text-accent">{icon}</span>
      <div>
        <div className="text-[10.5px] text-ink-muted">{label}</div>
        <div className="text-[15px] font-medium text-ink tnum">{value}{sub && <span className="text-[12px] font-normal text-ink-faint"> {sub}</span>}</div>
      </div>
    </div>
  );
}

/* ─── ERD bits ─── */
import { T_USERS, T_ORDERS, T_ITEMS, T_PRODUCTS, T_PAYMENTS, type Col } from './data';
export function MiniTable({ name, color, cols, className = '', style }: { name: string; color: string; cols: Col[]; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`w-[210px] overflow-hidden rounded-[9px] border border-line-strong bg-surface shadow-e2 ${className}`} style={style}>
      <div className="flex h-8 items-center gap-1.5 px-2.5 text-[11.5px] font-medium text-white" style={{ background: color }}>
        <Table2 size={12} /> {name}<span className="ml-auto text-[10px] opacity-75">{cols.length}</span>
      </div>
      {cols.map((c) => (
        <div key={c.n} className="flex h-[24px] items-center gap-1.5 border-t border-line px-2.5 text-[11px]">
          {c.pk ? <KeyRound size={10} className="text-[#d99a14]" /> : c.fk ? <Link2 size={10} className="text-accent" /> : <span className="w-[10px]" />}
          <span className="text-ink-2">{c.n}</span>
          <span className="ml-auto font-mono text-[10px] text-ink-faint">{c.t}</span>
        </div>
      ))}
    </div>
  );
}


/* ─── App frame used in the "one dashboard" section ─── */
export type MockTab = 'databases' | 'schema' | 'console';

export function AppMock({ tab }: { tab: MockTab }) {
  return (
    <div className="flex h-[520px] overflow-hidden rounded-[12px] border border-line bg-surface text-left shadow-e3">
      <div className="flex w-[46px] shrink-0 flex-col items-center gap-1.5 border-r border-line py-3">
        <LogoMark size={22} />
        <span className="h-2" />
        {[{ i: Database, k: 'databases' }, { i: Workflow, k: 'schema' }, { i: SquareTerminal, k: 'console' }, { i: History, k: 'h' }].map(({ i: I, k }) => (
          <span key={k} className={`flex h-7 w-7 items-center justify-center rounded-[6px] ${k === tab ? 'bg-accent-soft text-accent' : 'text-ink-faint'}`}><I size={14} /></span>
        ))}
      </div>

      {tab !== 'databases' && (
        <div className="hidden w-[200px] shrink-0 flex-col border-r border-line p-2.5 md:flex">
          <div className="flex items-center gap-2 rounded-[8px] border border-line px-2 py-1.5">
            <EngineTile id="postgresql" size={22} />
            <div className="min-w-0"><div className="truncate text-[11.5px] font-medium text-ink">orders-prod</div><div className="text-[10px] text-ink-faint">PostgreSQL · shop</div></div>
            <ChevronDown size={12} className="ml-auto text-ink-faint" />
          </div>
          <div className="mt-2 flex h-7 items-center gap-1.5 rounded-[6px] border border-line bg-subtle px-2 text-[11px] text-ink-faint"><Search size={11} /> Search tables</div>
          <div className="mt-2 space-y-px text-[11.5px]">
            <TreeRow depth={0} open icon={<Table2 size={12} className="text-[#d99a14]" />} label="Tables" count="5" />
            <TreeRow depth={1} open icon={<Table2 size={12} className="text-accent" />} label="orders" active />
            <TreeRow depth={2} open icon={<Columns3 size={12} className="text-[#2f9a64]" />} label="Columns" count="5" />
            {T_ORDERS.map((c) => <TreeRow key={c.n} depth={3} icon={c.pk ? <KeyRound size={10} className="text-[#d99a14]" /> : c.fk ? <Link2 size={10} className="text-accent" /> : <span className="h-2.5 w-2.5 rounded-[2px] border border-line-strong" />} label={c.n} type={c.t} />)}
            {['users', 'order_items', 'products', 'payments'].map((t) => <TreeRow key={t} depth={1} icon={<Table2 size={12} className="text-ink-faint" />} label={t} />)}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3 text-[11.5px]">
          <span className="text-ink-muted">Workspace</span><ChevronRight size={11} className="text-ink-faint" />
          <span className="font-medium text-ink">{tab === 'databases' ? 'Databases' : tab === 'schema' ? 'Schema' : 'SQL Console'}</span>
          {tab !== 'databases' && (
            <span className="seg ml-3 !p-[2px]">
              <button data-active={tab === 'schema'} className="!h-5 !text-[10.5px]"><Workflow size={11} /> ERD</button>
              <button data-active={tab === 'console'} className="!h-5 !text-[10.5px]"><SquareTerminal size={11} /> SQL</button>
            </span>
          )}
          {tab === 'databases' && <span className="ml-auto flex h-6 items-center gap-1 rounded-[5px] bg-accent px-2 text-[10.5px] font-medium text-white"><Plus size={11} /> Add database</span>}
        </div>
        <div className="min-h-0 flex-1">
          {tab === 'databases' && <DatabasesMock />}
          {tab === 'schema' && <SchemaMock />}
          {tab === 'console' && <ConsoleMock />}
        </div>
      </div>
    </div>
  );
}

function TreeRow({ depth, open, icon, label, count, type, active }: { depth: number; open?: boolean; icon: React.ReactNode; label: string; count?: string; type?: string; active?: boolean }) {
  return (
    <div className={`flex h-[22px] items-center gap-1.5 rounded-[5px] pr-1.5 ${active ? 'bg-hover text-ink' : 'text-ink-2'}`} style={{ paddingLeft: depth * 11 + 4 }}>
      {type === undefined ? <span className="w-3 text-ink-faint">{open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}</span> : null}
      {icon}<span className="truncate">{label}</span>
      {count && <span className="ml-auto text-[10px] text-ink-faint">{count}</span>}
      {type && <span className="ml-auto font-mono text-[9.5px] text-ink-faint">{type}</span>}
    </div>
  );
}

function DatabasesMock() {
  const rows = [
    { id: 'postgresql', n: 'orders-prod', db: 'shop', h: 'pg.internal:5432', s: 'Online', u: '2m ago' },
    { id: 'mysql', n: 'billing', db: 'invoices', h: 'mysql-02:3306', s: 'Online', u: '1h ago' },
    { id: 'mongodb', n: 'events', db: 'analytics', h: 'cluster0.mongo.net', s: 'Online', u: '3h ago' },
    { id: 'oracle', n: 'erp-legacy', db: 'ERP', h: 'ora-erp:1521', s: 'Unreachable', u: '2d ago' },
  ];
  return (
    <div className="h-full overflow-hidden bg-app p-4">
      <div className="grid grid-cols-4 gap-2.5">
        {[['Connections', '4'], ['Reachable', '3 / 4'], ['Drivers', '4 / 4'], ['Last activity', '2m ago']].map(([l, v]) => (
          <div key={l} className="rounded-[10px] border border-line bg-surface px-3 py-2.5">
            <div className="text-[10.5px] text-ink-muted">{l}</div>
            <div className="mt-1 font-display text-[17px] font-medium text-ink tnum">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 overflow-hidden rounded-[10px] border border-line bg-surface">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <span className="flex h-6 w-40 items-center gap-1.5 rounded-[5px] border border-line bg-subtle px-2 text-[10.5px] text-ink-faint"><Search size={10} /> Search</span>
          <span className="seg !p-[2px]">{['All', 'PostgreSQL', 'MySQL', 'MongoDB', 'Oracle'].map((x, i) => <button key={x} data-active={i === 0} className="!h-5 !px-2 !text-[10px]">{x}</button>)}</span>
        </div>
        {rows.map((r) => (
          <div key={r.n} className="flex items-center gap-3 border-t border-line px-3 py-2.5 text-[11.5px] first:border-t-0">
            <EngineTile id={r.id} size={26} />
            <div className="w-32"><div className="font-medium text-ink">{r.n}</div><div className="text-[10px] text-ink-faint">{r.db}</div></div>
            <span className="hidden w-40 font-mono text-[10.5px] text-ink-muted lg:block">{r.h}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${r.s === 'Online' ? 'bg-pos-bg text-pos' : 'bg-neg-bg text-neg'}`}>{r.s}</span>
            <span className="ml-auto text-[10.5px] text-ink-faint">{r.u}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SchemaMock() {
  return (
    <div className="dot-grid relative h-full overflow-hidden">
      <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g fill="none" stroke="#a0a0a4" strokeWidth="1.2">
          <path d="M 230 104 C 280 104, 270 92, 320 92" />
          <path d="M 530 120 C 580 120, 560 70, 610 70" />
          <path d="M 320 268 C 270 268, 280 304, 230 304" />
          <path d="M 530 316 C 580 316, 570 300, 620 300" />
        </g>
      </svg>
      <MiniTable name="users" color="#2f6fd6" cols={T_USERS} className="absolute" style={{ left: 20, top: 40 }} />
      <MiniTable name="orders" color="#d99a14" cols={T_ORDERS} className="absolute ring-[3px] ring-[#d99a14]/20" style={{ left: 320, top: 28 }} />
      <MiniTable name="products" color="#2f9a64" cols={T_PRODUCTS} className="absolute" style={{ left: 610, top: 30 }} />
      <MiniTable name="order_items" color="#b5603a" cols={T_ITEMS} className="absolute" style={{ left: 320, top: 210 }} />
      <MiniTable name="payments" color="#7357c6" cols={T_PAYMENTS} className="absolute" style={{ left: 20, top: 250 }} />
      <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-[7px] border border-line bg-surface px-2 py-1 text-[10.5px] text-ink-muted shadow-e1">+ <span className="tnum">100%</span> −</div>
    </div>
  );
}

function ConsoleMock() {
  const lines: React.ReactNode[] = [
    <><K>SELECT</K> u.full_name, <K>COUNT</K>(o.order_id) <K>AS</K> orders,</>,
    <>       <K>SUM</K>(o.total) <K>AS</K> revenue</>,
    <><K>FROM</K> users u</>,
    <><K>JOIN</K> orders o <K>ON</K> o.user_id = u.user_id</>,
    <><K>WHERE</K> o.status = <S>'paid'</S></>,
    <><K>GROUP BY</K> u.full_name</>,
    <><K>ORDER BY</K> revenue <K>DESC</K></>,
    <><K>LIMIT</K> <N>5</N>;</>,
  ];
  const rows = [['Rayhan Ali', 14, '6,420.00'], ['Rama Iyer', 11, '5,180.50'], ['Wolfgang Bauer', 9, '4,975.00'], ['Mamadou Diop', 9, '3,610.25'], ['Sofia Reyes', 7, '2,940.00']];
  return (
    <div className="flex h-full flex-col gap-2 bg-app p-2.5">
      <div className="overflow-hidden rounded-[9px] border border-line bg-surface">
        <div className="flex items-center gap-2 border-b border-line px-2.5 py-1.5">
          <span className="flex h-6 items-center gap-1 rounded-[5px] bg-accent px-2 text-[10.5px] font-medium text-white"><Play size={9} fill="currentColor" /> Run</span>
          <span className="text-[10.5px] text-ink-muted">Explain</span><span className="text-[10.5px] text-ink-muted">Optimize</span>
          <span className="ml-auto text-[10px] text-ink-faint">PostgreSQL · SQL</span>
        </div>
        <div className="py-2 font-mono text-[11px] leading-[1.7]">
          {lines.map((l, i) => (
            <div key={i} className={`flex ${i === 4 ? 'bg-subtle' : ''}`}><span className="w-8 shrink-0 pr-3 text-right text-ink-faint">{i + 1}</span><span className="whitespace-pre text-ink">{l}</span></div>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden rounded-[9px] border border-line bg-surface">
        <div className="flex items-center gap-3 border-b border-line px-2.5 py-1.5 text-[11px]">
          <span className="border-b-2 border-ink pb-1 font-medium text-ink">Query results</span>
          <span className="ml-auto flex items-center gap-1 rounded-[5px] bg-pos-bg px-1.5 py-0.5 text-[10px] text-pos"><CheckCircle2 size={10} /> 5 rows · 2.3 ms</span>
        </div>
        <table className="w-full text-[11px]">
          <thead className="bg-subtle text-left text-ink-muted"><tr><th className="px-2.5 py-1.5 font-medium">full_name</th><th className="px-2.5 py-1.5 font-medium">orders</th><th className="px-2.5 py-1.5 font-medium">revenue</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-line text-ink-2">{r.map((c, i) => <td key={i} className="px-2.5 py-1.5 tnum">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

const K = ({ children }: { children: React.ReactNode }) => <span className="text-[#2563eb]">{children}</span>;
const S = ({ children }: { children: React.ReactNode }) => <span className="text-[#2f8a57]">{children}</span>;
const N = ({ children }: { children: React.ReactNode }) => <span className="text-[#b5603a]">{children}</span>;
