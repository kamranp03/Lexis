import { useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Database, Activity, Workflow, SquareTerminal, History, Download, FileJson,
  KeyRound, MousePointerClick, Move, Command, Check,
} from 'lucide-react';
import { Logo } from '../components/brand/Logo';
import { ENGINES, type EngineId } from '../lib/engines';
import { EngineTile } from '../components/brand/EngineTile';
import { Scenery } from './Scenery';
import { OverviewCard, StatCard, MiniTable, AppMock, type MockTab } from './Mocks';
import { T_USERS, T_ORDERS } from './data';

const APP = '/app';

export function Landing() {
  return (
    <div className="min-h-screen bg-app text-ink-2 [font-size:14px]">
      <Nav />
      <Hero />
      <Engines />
      <Capabilities />
      <Dashboard />
      <Workflow3 />
      <Details />
      <Cta />
      <Footer />
    </div>
  );
}

function Container({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1200px] px-6 ${className}`}>{children}</div>;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-accent" />{children}
    </span>
  );
}

function H2({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`font-display text-[40px] font-medium leading-[1.08] tracking-[-0.03em] text-ink md:text-[46px] ${className}`}>{children}</h2>;
}

/* ─── Nav ─── */
function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-app/80 backdrop-blur-md">
      <Container className="flex h-16 items-center">
        <a href="/" aria-label="Lexis home"><Logo size={26} /></a>
        <nav className="ml-12 hidden items-center gap-7 text-[13.5px] text-ink-muted md:flex">
          <a href="#product" className="hover:text-ink">Product</a>
          <a href="#dashboard" className="hover:text-ink">Dashboard</a>
          <a href="#engines" className="hover:text-ink">Engines</a>
          <a href="#workflow" className="hover:text-ink">How it works</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={APP} className="btn btn-outline btn-lg hidden sm:inline-flex">Open workspace</a>
          <a href={APP} className="btn btn-dark btn-lg">Get started</a>
        </div>
      </Container>
    </header>
  );
}

/* ─── Hero ─── */
function Hero() {
  return (
    <section className="pt-14 md:pt-20">
      <Container>
        <span className="chip rise h-7 rounded-[7px] px-3 text-[12px]">Multi-database workspace</span>
        <div className="mt-6 grid items-end gap-10 lg:grid-cols-[1.35fr_1fr]">
          <h1 className="rise font-display text-[46px] font-medium leading-[1.02] tracking-[-0.035em] text-ink sm:text-[60px] lg:text-[68px]" style={{ animationDelay: '60ms' }}>
            Manage every database<br className="hidden sm:block" /> from one workspace
          </h1>
          <div className="rise pb-2" style={{ animationDelay: '120ms' }}>
            <p className="max-w-[420px] text-[15.5px] leading-relaxed text-ink-muted">
              Connect PostgreSQL, MySQL, MongoDB and Oracle side by side. Map schemas visually, run queries, and keep every connection healthy from a single place.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <a href={APP} className="btn btn-dark btn-lg">Get started <ArrowRight size={15} /></a>
              <a href="#dashboard" className="btn btn-outline btn-lg">See the dashboard</a>
            </div>
          </div>
        </div>

        <div className="rise relative mt-14 h-[460px] overflow-hidden rounded-[22px] border border-line md:h-[560px]" style={{ animationDelay: '200ms' }}>
          <Scenery className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 flex items-start justify-center pt-12 md:pt-16">
            <div className="relative">
              <div className="scale-[0.78] origin-top sm:scale-100"><OverviewCard /></div>
              <div className="absolute -right-[230px] top-10 hidden lg:block"><StatCard icon={<Database size={15} />} label="Databases online" value="4" sub="/ 4" /></div>
              <div className="absolute -right-[180px] top-[132px] hidden lg:block"><StatCard icon={<Activity size={15} />} label="Median query time" value="2.4" sub="ms" /></div>
              <div className="absolute -left-[250px] top-[150px] hidden lg:block">
                <MiniTable name="users" color="#2f6fd6" cols={T_USERS.slice(0, 4)} />
              </div>
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-app/70 to-transparent" />
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full border border-white/60 bg-surface/80 px-3 py-1 text-[12px] text-ink-muted backdrop-blur">Workspace overview</div>
        </div>
      </Container>
    </section>
  );
}

/* ─── Engines ─── */
function Engines() {
  return (
    <section id="engines" className="py-16">
      <Container>
        <p className="text-center text-[13px] text-ink-muted">Works with the engines your team already runs</p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-14 gap-y-6">
          {(Object.keys(ENGINES) as EngineId[]).map((id) => {
            const E = ENGINES[id];
            return (
              <div key={id} className="flex items-center gap-2.5 opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0">
                <E.Icon size={24} />
                <span className="font-display text-[19px] font-medium tracking-[-0.01em] text-ink">{E.label}</span>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

/* ─── Capabilities ─── */
function Capabilities() {
  return (
    <section id="product" className="py-20">
      <Container>
        <div className="text-center">
          <Eyebrow>Platform capabilities</Eyebrow>
          <H2 className="mx-auto mt-4 max-w-[680px]">Everything you need to run several databases at once</H2>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          <Feature icon={<Database size={15} />} title="One home for connections" body="Add a database by host or URI, see which ones respond, and switch between them in a click.">
            <div className="space-y-2">
              {([['postgresql', 'orders-prod', true], ['mysql', 'billing', true], ['mongodb', 'events', true], ['oracle', 'erp-legacy', false]] as const).map(([id, n, ok]) => (
                <div key={n} className="flex items-center gap-2.5 rounded-[8px] border border-line bg-surface px-2.5 py-2">
                  <EngineTile id={id} size={24} />
                  <span className="text-[12px] text-ink-2">{n}</span>
                  <span className={`ml-auto flex items-center gap-1 text-[11px] ${ok ? 'text-pos' : 'text-ink-faint'}`}><span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-pos' : 'bg-ink-faint'}`} />{ok ? 'Online' : 'Idle'}</span>
                </div>
              ))}
            </div>
          </Feature>

          <Feature icon={<Workflow size={15} />} title="Schema you can see" body="Every table, column, key and relation laid out as a diagram you can drag, zoom and inspect.">
            <div className="relative h-[178px]">
              <svg className="absolute inset-0 h-full w-full" aria-hidden="true"><path d="M 150 52 C 190 52, 170 112, 210 112" fill="none" stroke="#a0a0a4" strokeWidth="1.2" /></svg>
              <MiniTable name="users" color="#2f6fd6" cols={T_USERS.slice(0, 4)} className="absolute left-0 top-0 !w-[150px]" />
              <MiniTable name="orders" color="#d99a14" cols={T_ORDERS.slice(0, 4)} className="absolute right-0 top-[56px] !w-[150px]" />
            </div>
          </Feature>

          <Feature icon={<SquareTerminal size={15} />} title="A console that fits each engine" body="SQL for relational databases, JSON queries for MongoDB, with completion for your own table names.">
            <div className="overflow-hidden rounded-[8px] border border-line bg-surface font-mono text-[11px] leading-[1.8]">
              <div className="flex items-center gap-2 border-b border-line px-2.5 py-1.5 font-sans">
                <span className="rounded-[4px] bg-accent px-1.5 py-0.5 text-[10px] font-medium text-white">Run</span>
                <span className="text-[10px] text-ink-faint">Ctrl + Enter</span>
              </div>
              <div className="px-3 py-2 text-ink">
                <div><span className="text-[#2563eb]">SELECT</span> status, <span className="text-[#2563eb]">COUNT</span>(*)</div>
                <div><span className="text-[#2563eb]">FROM</span> orders</div>
                <div><span className="text-[#2563eb]">GROUP BY</span> status;</div>
              </div>
              <div className="flex items-center gap-1.5 border-t border-line px-2.5 py-1.5 font-sans text-[10.5px] text-pos"><Check size={11} /> 4 rows · 1.8 ms</div>
            </div>
          </Feature>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <SmallFeature icon={<History size={15} />} title="History per database" body="Every query is kept with its timing and row count. Star the ones you reuse." />
          <SmallFeature icon={<Download size={15} />} title="Export in one click" body="Download any result set as CSV or JSON straight from the results panel." />
          <SmallFeature icon={<FileJson size={15} />} title="Documents, not just rows" body="MongoDB results open as collapsible documents, so nested data stays readable." />
        </div>
      </Container>
    </section>
  );
}

function Feature({ icon, title, body, children }: { icon: React.ReactNode; title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="card flex flex-col overflow-hidden !rounded-[16px]">
      <div className="p-6 pb-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-line bg-subtle text-ink-muted">{icon}</span>
          <h3 className="text-[15px] font-medium text-ink">{title}</h3>
        </div>
        <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-muted">{body}</p>
      </div>
      <div className="mt-auto border-t border-line bg-subtle p-5">{children}</div>
    </div>
  );
}

function SmallFeature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex gap-3.5 rounded-[16px] border border-line bg-surface p-5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-line bg-subtle text-ink-muted">{icon}</span>
      <div>
        <h3 className="text-[14px] font-medium text-ink">{title}</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

/* ─── Dashboard ─── */
const TABS: { id: MockTab; label: string; icon: typeof Database; caption: string }[] = [
  { id: 'databases', label: 'Databases', icon: Database, caption: 'Every connection, its engine, host and health in one table.' },
  { id: 'schema', label: 'Schema diagram', icon: Workflow, caption: 'Tables and foreign keys drawn as a diagram you can arrange.' },
  { id: 'console', label: 'SQL console', icon: SquareTerminal, caption: 'Write, run and export queries next to the schema tree.' },
];

function Dashboard() {
  const [tab, setTab] = useState<MockTab>('schema');
  return (
    <section id="dashboard" className="py-20">
      <Container>
        <div className="text-center">
          <Eyebrow>One dashboard</Eyebrow>
          <H2 className="mx-auto mt-4 max-w-[640px]">Operate your databases from one dashboard</H2>
          <p className="mx-auto mt-4 max-w-[520px] text-[15px] leading-relaxed text-ink-muted">Switch between engines without switching tools. The same explorer, diagram and console work for each of them.</p>
        </div>

        <div className="mt-12 overflow-hidden rounded-[22px] border border-line bg-surface">
          <div className="grid grid-cols-3 border-b border-line">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)} className={`flex h-12 items-center justify-center gap-2 border-r border-line text-[13px] last:border-r-0 ${tab === id ? 'bg-surface font-medium text-ink' : 'bg-subtle text-ink-muted hover:text-ink'}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <div className="relative overflow-hidden px-4 pt-10 md:px-14">
            <Scenery className="absolute inset-0 h-full w-full" />
            <div className="relative mx-auto max-w-[980px] translate-y-px">
              <AppMock tab={tab} />
            </div>
          </div>
        </div>
        <p className="mt-4 text-center text-[13px] text-ink-muted">{TABS.find((t) => t.id === tab)!.caption}</p>
      </Container>
    </section>
  );
}

/* ─── How it works ─── */
function Workflow3() {
  const steps = [
    { n: '01', t: 'Connect', b: 'Pick an engine and enter host details or paste a connection URI. Lexis checks the driver is available before you save.' },
    { n: '02', t: 'Map', b: 'Open the schema diagram to see tables, keys and relations. Drag tables into place; the layout is remembered.' },
    { n: '03', t: 'Query', b: 'Double-click any table to start a query, run it with Ctrl + Enter, then sort, filter and export the results.' },
  ];
  return (
    <section id="workflow" className="py-20">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[1fr_1.5fr]">
          <div>
            <Eyebrow>How it works</Eyebrow>
            <H2 className="mt-4">From connection string to answers in minutes</H2>
            <a href={APP} className="btn btn-outline btn-lg mt-8">Open the workspace <ArrowUpRight size={15} /></a>
          </div>
          <ol className="grid gap-px overflow-hidden rounded-[16px] border border-line bg-line">
            {steps.map((s) => (
              <li key={s.n} className="flex gap-6 bg-surface p-6">
                <span className="font-display text-[15px] text-ink-faint tnum">{s.n}</span>
                <div>
                  <h3 className="font-display text-[20px] font-medium tracking-[-0.01em] text-ink">{s.t}</h3>
                  <p className="mt-1.5 max-w-[520px] text-[14px] leading-relaxed text-ink-muted">{s.b}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}

/* ─── Details ─── */
function Details() {
  const items = [
    { icon: <Command size={15} />, t: 'Ctrl + Enter to run', b: 'Run the editor contents without reaching for the mouse.' },
    { icon: <MousePointerClick size={15} />, t: 'Double-click to query', b: 'Any table in the tree or diagram opens a ready-made SELECT.' },
    { icon: <Move size={15} />, t: 'Layouts that stay put', b: 'Diagram positions are saved per database between visits.' },
    { icon: <KeyRound size={15} />, t: 'Keys at a glance', b: 'Primary and foreign keys are marked everywhere columns appear.' },
  ];
  return (
    <section className="py-16">
      <Container>
        <div className="grid gap-px overflow-hidden rounded-[16px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {items.map((i) => (
            <div key={i.t} className="bg-surface p-6">
              <span className="text-ink-muted">{i.icon}</span>
              <h3 className="mt-4 text-[14px] font-medium text-ink">{i.t}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{i.b}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

/* ─── CTA ─── */
function Cta() {
  return (
    <section className="py-16">
      <Container>
        <div className="relative overflow-hidden rounded-[22px] border border-line">
          <Scenery variant="dusk" className="absolute inset-0 h-full w-full" />
          <div className="relative px-8 py-20 text-center md:py-24">
            <h2 className="mx-auto max-w-[640px] font-display text-[40px] font-medium leading-[1.08] tracking-[-0.03em] text-white md:text-[50px]">Bring every database into one place</h2>
            <p className="mx-auto mt-4 max-w-[460px] text-[15px] leading-relaxed text-white/75">Add your first connection and see its schema in under a minute.</p>
            <div className="mt-8 flex justify-center gap-2.5">
              <a href={APP} className="btn btn-lg bg-white text-[#1c1c1c] hover:bg-white/90">Get started <ArrowRight size={15} /></a>
              <a href="#product" className="btn btn-lg border border-white/30 text-white hover:bg-white/10">Explore features</a>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ─── Footer ─── */
function Footer() {
  const cols = [
    { h: 'Product', l: [['Databases', '#product'], ['Schema diagram', '#dashboard'], ['SQL console', '#dashboard'], ['Query history', '#product']] },
    { h: 'Engines', l: (Object.keys(ENGINES) as EngineId[]).map((id) => [ENGINES[id].label, '#engines']) },
    { h: 'Workspace', l: [['Open app', APP], ['How it works', '#workflow']] },
  ];
  return (
    <footer className="border-t border-line pb-10 pt-14">
      <Container>
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Logo size={26} />
            <p className="mt-3 max-w-[280px] text-[13px] leading-relaxed text-ink-muted">One workspace for PostgreSQL, MySQL, MongoDB and Oracle.</p>
          </div>
          {cols.map((c) => (
            <div key={c.h}>
              <h4 className="text-[12.5px] font-medium text-ink">{c.h}</h4>
              <ul className="mt-3 space-y-2">
                {c.l.map(([t, href]) => <li key={t}><a href={href} className="text-[13px] text-ink-muted hover:text-ink">{t}</a></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex items-center justify-between border-t border-line pt-6 text-[12px] text-ink-faint">
          <span>© {new Date().getFullYear()} Lexis</span>
          <span>Built for teams that run more than one database.</span>
        </div>
      </Container>
    </footer>
  );
}
