import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Play, Pause, Check, MessageSquareText, Table2, KeyRound, Link2, Lock, CornerDownLeft, ArrowUp } from 'lucide-react';
import { SiPostgresql } from 'react-icons/si';
import { LogoMark } from '../components/brand/Logo';
import { Scenery } from './Scenery';

/*
 * The "how it works" film: a coded animation of the real interface (no video file, so it is
 * sharp at any size and weighs nothing). Four chapters; each renders from its own clock `t` (ms),
 * and a camera (scale + pan) zooms into the part that matters, then back out.
 * Everything is drawn on a fixed 960x540 stage that is scaled to fit.
 */

const STAGE_W = 960;
const STAGE_H = 540;

type Chapter = { id: string; label: string; caption: string; ms: number };
const CHAPTERS: Chapter[] = [
  { id: 'connect', label: 'Connect', caption: 'Paste a connection string. Lexis detects the engine and checks it, and the password is encrypted.', ms: 6000 },
  { id: 'ask', label: 'Ask in plain English', caption: 'Describe what you need. Lexis writes the SQL from your schema and runs it if it only reads data.', ms: 8000 },
  { id: 'schema', label: 'See the schema', caption: 'Every table and relation as a diagram. Drag tables into place; the layout is remembered.', ms: 6500 },
  { id: 'assistant', label: 'Get help', caption: 'The assistant answers questions about Lexis. It only sees your chat, never your data.', ms: 6500 },
];

/* ─── timing helpers ─── */
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2); // easeInOutCubic
/** 0 → 1 between ms a and b (eased). */
const p = (t: number, a: number, b: number) => ease(clamp01((t - a) / (b - a)));
const typed = (text: string, t: number, start: number, cps = 32) => text.slice(0, Math.max(0, Math.floor(((t - start) / 1000) * cps)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

type Cam = { k: number; x: number; y: number }; // zoom and the stage point kept at the centre
/** Camera keyframes: [time, cam]; eased between neighbours. */
function camAt(t: number, keys: [number, Cam][]): Cam {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, c1] = keys[i];
    const [t0, c0] = keys[i - 1];
    if (t <= t1) {
      const k = p(t, t0, t1);
      return { k: mix(c0.k, c1.k, k), x: mix(c0.x, c1.x, k), y: mix(c0.y, c1.y, k) };
    }
  }
  return keys[keys.length - 1][1];
}
const CENTER: Cam = { k: 1, x: STAGE_W / 2, y: STAGE_H / 2 };

export function ProductFilm() {
  const [chapter, setChapter] = useState(0);
  const [t, setT] = useState(0);
  const tRef = useRef(0);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [playing, setPlaying] = useState(!reduced);
  const [visible, setVisible] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  // Fit the 960x540 stage to the frame width.
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / STAGE_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Only run while on screen.
  useEffect(() => {
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Clock
  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      tRef.current += now - last; last = now;
      if (tRef.current >= CHAPTERS[chapter].ms) {
        tRef.current = 0;
        setT(0);
        setChapter((c) => (c + 1) % CHAPTERS.length);
        return; // the effect restarts for the next chapter
      }
      setT(tRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, chapter]);

  const jump = (i: number) => { tRef.current = 0; setChapter(i); setT(0); setPlaying(true); };
  const ch = CHAPTERS[chapter];
  // Reduced motion / paused at the start of a chapter: show its finished state instead of a blank one.
  const shownT = !playing && t === 0 ? ch.ms - 600 : t;

  return (
    <div>
      <div className="relative overflow-hidden rounded-[22px] border border-line">
        <Scenery className="absolute inset-0 h-full w-full" />
        <div className="relative px-4 pb-0 pt-8 md:px-12 md:pt-12">
          {/* Window */}
          <div className="mx-auto max-w-[960px] overflow-hidden rounded-t-[12px] border border-b-0 border-white/70 bg-surface shadow-e3">
            <div className="flex h-9 items-center gap-2 border-b border-line bg-subtle px-3">
              <span className="h-2.5 w-2.5 rounded-full bg-[#e5e5e7]" /><span className="h-2.5 w-2.5 rounded-full bg-[#e5e5e7]" /><span className="h-2.5 w-2.5 rounded-full bg-[#e5e5e7]" />
              <span className="mx-auto flex items-center gap-1.5 rounded-[6px] bg-surface px-3 py-0.5 text-[11px] text-ink-faint"><Lock size={10} /> lexis · workspace</span>
            </div>
            <div ref={box} className="relative w-full overflow-hidden bg-app" style={{ height: STAGE_H * scale }}>
              <div className="absolute left-0 top-0 origin-top-left" style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})` }}>
                <SceneView id={ch.id} t={shownT} />
              </div>
              {!playing && (
                <button onClick={() => setPlaying(true)} className="absolute inset-0 flex items-center justify-center bg-[rgba(10,10,12,.08)]" aria-label="Play">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-surface shadow-e3"><Play size={20} fill="currentColor" className="ml-0.5" /></span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Player controls: play/pause + chapters with progress */}
      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={() => setPlaying(!playing)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-ink shadow-e1 hover:bg-subtle"
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
        </button>
        <div className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-4">
          {CHAPTERS.map((c, i) => {
            const fill = i < chapter ? 100 : i === chapter ? (t / c.ms) * 100 : 0;
            return (
              <button key={c.id} onClick={() => jump(i)} className="group text-left" aria-current={i === chapter ? 'step' : undefined}>
                <span className="block h-[3px] overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${fill}%` }} />
                </span>
                <span className={`mt-2 block text-[12.5px] ${i === chapter ? 'font-medium text-ink' : 'text-ink-muted group-hover:text-ink'}`}>
                  <span className="tnum text-ink-faint">0{i + 1}</span> &nbsp;{c.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-3 min-h-[40px] max-w-[640px] text-[13.5px] leading-relaxed text-ink-muted">{ch.caption}</p>
    </div>
  );
}

function SceneView({ id, t }: { id: string; t: number }) {
  if (id === 'connect') return <ConnectScene t={t} />;
  if (id === 'ask') return <AskScene t={t} />;
  if (id === 'schema') return <SchemaScene t={t} />;
  return <AssistantScene t={t} />;
}

/** Camera wrapper: zoom `k` around stage point (x, y). */
function Camera({ cam, children }: { cam: Cam; children: ReactNode }) {
  // Never pan past the edge of the stage (no empty bands when zoomed in).
  const clamp = (v: number, size: number) => (cam.k >= 1 ? Math.min(0, Math.max(size - size * cam.k, v)) : v);
  const tx = clamp(STAGE_W / 2 - cam.x * cam.k, STAGE_W);
  const ty = clamp(STAGE_H / 2 - cam.y * cam.k, STAGE_H);
  return <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${tx}px, ${ty}px) scale(${cam.k})` }}>{children}</div>;
}

function Cursor({ x, y, pressed = false }: { x: number; y: number; pressed?: boolean }) {
  return (
    <svg className="pointer-events-none absolute z-30" style={{ left: x, top: y, transform: `scale(${pressed ? 0.88 : 1})`, transformOrigin: '2px 2px' }} width="18" height="22" viewBox="0 0 18 22" aria-hidden="true">
      <path d="M2 2 L2 17 L6 13.5 L9 20 L11.6 18.8 L8.7 12.6 L14 12.4 Z" fill="#1c1c1c" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** Minimal app chrome shared by scenes: slim rail + top bar. */
function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="absolute inset-0 flex">
      <div className="flex w-[52px] flex-col items-center gap-3 border-r border-line bg-surface py-3">
        <LogoMark size={24} />
        {[0, 1, 2, 3].map((i) => <span key={i} className={`h-7 w-7 rounded-[7px] ${i === 0 ? 'bg-muted' : ''}`}><span className="m-[9px] block h-[10px] w-[10px] rounded-[3px] border-[1.5px] border-ink-faint" /></span>)}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-10 items-center border-b border-line bg-surface px-4 text-[11.5px] text-ink-muted">Workspace <span className="mx-1.5 text-ink-faint">›</span> <span className="font-medium text-ink">{title}</span></div>
        <div className="relative min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

/* ─── 1. Connect ─── */
const CONN = 'postgresql://app:••••••••@ep-quiet-sun.neon.tech/shop';
function ConnectScene({ t }: { t: number }) {
  const cam = camAt(t, [[0, { k: 1.35, x: 505, y: 230 }], [2600, { k: 1.35, x: 505, y: 230 }], [3600, { k: 1.12, x: 505, y: 280 }], [4600, CENTER]]);
  const connected = t > 3600;
  const cur = { x: mix(700, 594, p(t, 2500, 3300)), y: mix(420, 357, p(t, 2500, 3300)) };
  return (
    <Camera cam={cam}>
      <Shell title="Databases">
        <div className="p-5">
          <div className="text-[17px] font-medium text-ink">Databases</div>
          <div className="mt-3 rounded-[10px] border border-line bg-surface" style={{ opacity: p(t, 4200, 4800) }}>
            <div className="flex items-center gap-3 px-4 py-3 text-[12px]">
              <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[#e5f7ef] text-[#0b8a5c] text-[10px] font-semibold">N</span>
              <span className="font-medium text-ink">shop</span><span className="text-ink-faint">Neon · PostgreSQL</span>
              <span className="ml-auto flex items-center gap-1.5 text-pos"><span className="h-1.5 w-1.5 rounded-full bg-pos" />Online</span>
            </div>
          </div>
        </div>
        {/* modal */}
        <div className="absolute inset-0 flex items-start justify-center bg-[rgba(10,10,12,.18)] pt-16" style={{ opacity: 1 - p(t, 3900, 4400) }}>
          <div className="w-[440px] rounded-[12px] border border-line bg-surface p-5 shadow-e3">
            <div className="text-[14px] font-medium text-ink">Add a cloud database</div>
            <div className="mt-3 flex gap-1.5">
              {['Neon', 'Supabase', 'Atlas', 'PlanetScale'].map((n, i) => (
                <span key={n} className={`rounded-[7px] border px-2.5 py-1 text-[11px] ${i === 0 ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-muted'}`}>{n}</span>
              ))}
            </div>
            <div className="mt-3 text-[10.5px] text-ink-muted">Connection string</div>
            <div className="mt-1 flex h-8 items-center rounded-[7px] border border-accent px-2.5 font-mono text-[10.5px] text-ink shadow-[0_0_0_3px_var(--color-accent-soft)]">
              {typed(CONN, t, 400, 26)}<span className="ml-px h-3.5 w-px animate-pulse bg-ink" />
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-ink-faint" style={{ opacity: p(t, 2200, 2500) }}>
              <SiPostgresql size={11} color="#336791" /> PostgreSQL detected · password encrypted
            </div>
            <div className="mt-4 flex justify-end">
              <span className={`flex h-7 items-center gap-1.5 rounded-[6px] px-3 text-[11.5px] font-medium text-white ${connected ? 'bg-pos' : 'bg-accent'}`}>
                {connected ? <><Check size={12} /> Connected</> : 'Connect'}
              </span>
            </div>
          </div>
        </div>
      </Shell>
      {t > 2400 && t < 4200 && <Cursor x={cur.x} y={cur.y} pressed={t > 3300 && t < 3500} />}
    </Camera>
  );
}

/* ─── 2. Ask in plain English ─── */
const PROMPT = 'top 5 customers by revenue this month';
const SQL = [
  'SELECT u.full_name, SUM(o.total) AS revenue',
  'FROM orders o JOIN users u ON u.user_id = o.user_id',
  "WHERE o.placed_at >= date_trunc('month', now())",
  'GROUP BY u.full_name ORDER BY revenue DESC LIMIT 5;',
];
const SQL_OFFSETS = SQL.map((_, i) => SQL.slice(0, i).reduce((n, l) => n + l.length, 0));
const ROWS = [['Ava Patel', '12,480.00'], ['Liam Chen', '9,915.50'], ['Noah Kim', '8,302.10'], ['Mia Rossi', '7,644.00'], ['Zoe Silva', '6,120.75']];
function AskScene({ t }: { t: number }) {
  const cam = camAt(t, [[0, { k: 1.4, x: 400, y: 150 }], [2600, { k: 1.4, x: 400, y: 150 }], [3400, { k: 1.25, x: 440, y: 220 }], [5000, { k: 1.25, x: 440, y: 260 }], [6000, CENTER]]);
  const sqlStart = 2900;
  const chars = Math.max(0, Math.floor((t - sqlStart) / 12));
  const sqlLines = SQL.map((l, i) => l.slice(0, Math.max(0, chars - SQL_OFFSETS[i])));
  return (
    <Camera cam={cam}>
      <Shell title="SQL console">
        <div className="flex h-full flex-col gap-2.5 p-3">
          <div className="rounded-[10px] border border-accent bg-surface shadow-[0_0_0_3px_var(--color-accent-soft)]">
            <div className="flex items-center gap-2.5 px-3 py-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
                {t > 2400 && t < 3000 ? <LogoMark size={15} animated /> : <MessageSquareText size={14} />}
              </span>
              <span className="flex-1 text-[13px] text-ink">{typed(PROMPT, t, 300, 22) || <span className="text-ink-faint">Ask in plain English…</span>}</span>
              <span className={`flex h-7 items-center gap-1 rounded-[6px] px-2.5 text-[11px] font-medium text-white ${t > 2300 && t < 2600 ? 'bg-ink-2' : 'bg-ink'}`}>Write query <CornerDownLeft size={10} /></span>
            </div>
            <div className="flex items-center gap-1.5 border-t border-line bg-subtle px-3 py-1 text-[10px] text-ink-faint"><Lock size={9} /> The AI sees table and column names, never your rows.</div>
          </div>
          <div className="rounded-[10px] border border-line bg-surface">
            <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
              <span className="rounded-[5px] bg-accent px-2 py-0.5 text-[10px] font-medium text-white">Run</span>
              <span className="text-[10px] text-ink-faint">Explain · Optimize · Fix</span>
            </div>
            <div className="h-[92px] px-3 py-2 font-mono text-[10.5px] leading-[1.75] text-ink">
              {sqlLines.map((l, i) => <div key={i}><span className="mr-3 text-ink-faint">{i + 1}</span>{highlight(l)}</div>)}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden rounded-[10px] border border-line bg-surface">
            <div className="flex items-center border-b border-line px-3 py-1.5 text-[10.5px]">
              <span className="font-medium text-ink">Results</span>
              {t > 4600 && <span className="ml-auto rounded-[5px] bg-pos-bg px-1.5 py-0.5 text-[10px] text-pos">5 rows · 3.1 ms</span>}
            </div>
            <div className="grid grid-cols-[1fr_120px] border-b border-line bg-subtle px-3 py-1 text-[10px] font-medium text-ink-muted"><span>full_name</span><span className="text-right">revenue</span></div>
            {ROWS.map(([n, v], i) => (
              <div key={n} className="grid grid-cols-[1fr_120px] border-b border-line px-3 py-1 text-[11px]" style={{ opacity: p(t, 4600 + i * 120, 4900 + i * 120) }}>
                <span className="text-ink-2">{n}</span><span className="text-right font-mono text-ink tnum">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </Shell>
    </Camera>
  );
}

const KW = /\b(SELECT|FROM|JOIN|ON|WHERE|GROUP BY|ORDER BY|DESC|LIMIT|AS|SUM)\b/g;
function highlight(line: string) {
  const parts: ReactNode[] = []; let last = 0; let m: RegExpExecArray | null;
  KW.lastIndex = 0;
  while ((m = KW.exec(line))) {
    parts.push(line.slice(last, m.index));
    parts.push(<span key={m.index} className="text-[#2563eb]">{m[0]}</span>);
    last = m.index + m[0].length;
  }
  parts.push(line.slice(last));
  return parts;
}

/* ─── 3. Schema ─── */
type Card = { name: string; color: string; cols: [string, string, 'pk' | 'fk' | ''][] };
const USERS: Card = { name: 'users', color: '#2f6fd6', cols: [['user_id', 'int', 'pk'], ['email', 'varchar', ''], ['full_name', 'varchar', ''], ['created_at', 'timestamp', '']] };
const ORDERS: Card = { name: 'orders', color: '#d99a14', cols: [['order_id', 'int', 'pk'], ['user_id', 'int', 'fk'], ['status', 'enum', ''], ['total', 'decimal', '']] };
const PRODUCTS: Card = { name: 'products', color: '#2f8a57', cols: [['product_id', 'int', 'pk'], ['name', 'varchar', ''], ['price', 'decimal', '']] };
const ITEMS: Card = { name: 'order_items', color: '#7c4dd6', cols: [['item_id', 'int', 'pk'], ['order_id', 'int', 'fk'], ['product_id', 'int', 'fk'], ['qty', 'int', '']] };
const CW = 200;
function SchemaScene({ t }: { t: number }) {
  const cam = camAt(t, [[0, { k: 0.92, x: 480, y: 270 }], [1200, { k: 1.18, x: 360, y: 260 }], [4200, { k: 1.18, x: 380, y: 250 }], [5400, CENTER]]);
  const drag = p(t, 1800, 3600);
  const orders = { x: mix(290, 315, drag), y: mix(265, 200, drag) };
  const pos: Record<string, { x: number; y: number }> = { users: { x: 50, y: 70 }, orders, products: { x: 745, y: 55 }, order_items: { x: 530, y: 320 } };
  const rowY = (card: Card, col: string) => 30 + 22 + card.cols.findIndex((c) => c[0] === col) * 24 + 12;
  const edge = (a: Card, ac: string, b: Card, bc: string) => {
    const A = pos[a.name], B = pos[b.name];
    const leftToRight = B.x > A.x;
    const sx = leftToRight ? A.x + CW : A.x, tx = leftToRight ? B.x : B.x + CW;
    const sy = A.y + rowY(a, ac), ty = B.y + rowY(b, bc);
    const m = Math.abs(tx - sx) / 2 * (leftToRight ? 1 : -1);
    return `M ${sx} ${sy} C ${sx + m} ${sy}, ${tx - m} ${ty}, ${tx} ${ty}`;
  };
  const grabbing = t > 1600 && t < 3800;
  return (
    <Camera cam={cam}>
      <div className="dot-grid absolute inset-0" />
      <svg className="absolute inset-0 overflow-visible" width={STAGE_W} height={STAGE_H}>
        {[edge(ORDERS, 'user_id', USERS, 'user_id'), edge(ITEMS, 'order_id', ORDERS, 'order_id'), edge(ITEMS, 'product_id', PRODUCTS, 'product_id')].map((d, i) => (
          <path key={i} d={d} fill="none" stroke={i === 0 && grabbing ? 'var(--color-accent)' : '#a0a0a4'} strokeWidth={i === 0 && grabbing ? 1.8 : 1.2} />
        ))}
      </svg>
      {[USERS, ORDERS, PRODUCTS, ITEMS].map((c) => (
        <MiniCard key={c.name} card={c} x={pos[c.name].x} y={pos[c.name].y} lifted={c.name === 'orders' && grabbing} />
      ))}
      {t > 1200 && t < 4200 && <Cursor x={orders.x + 120} y={orders.y + 14} pressed={grabbing} />}
    </Camera>
  );
}

function MiniCard({ card, x, y, lifted }: { card: Card; x: number; y: number; lifted: boolean }) {
  const style: CSSProperties = {
    left: x, top: y, width: CW,
    boxShadow: lifted ? `0 0 0 3px ${card.color}22, var(--shadow-e3)` : 'var(--shadow-e2)',
    transform: lifted ? 'scale(1.02)' : undefined, transition: 'box-shadow .2s, transform .2s',
  };
  return (
    <div className="absolute overflow-hidden rounded-[9px] border border-line-strong bg-surface" style={style}>
      <div className="flex h-[30px] items-center gap-1.5 border-b border-line px-2.5" style={{ background: `color-mix(in srgb, ${card.color} 9%, white)`, boxShadow: `inset 0 3px 0 ${card.color}` }}>
        <span className="flex h-4 w-4 items-center justify-center rounded-[4px] text-white" style={{ background: card.color }}><Table2 size={9} /></span>
        <span className="text-[11px] font-medium text-ink">{card.name}</span>
      </div>
      <div className="border-b border-line px-2.5 py-1 text-[8.5px] font-medium uppercase tracking-[0.05em] text-ink-faint">Name · Type</div>
      {card.cols.map(([n, ty, k]) => (
        <div key={n} className="flex h-6 items-center gap-1.5 px-2.5 text-[10.5px]">
          {k === 'pk' ? <KeyRound size={9} className="text-[#d99a14]" /> : k === 'fk' ? <Link2 size={9} className="text-accent" /> : <span className="w-[9px]" />}
          <span className={k === 'pk' ? 'font-medium text-ink' : 'text-ink-2'}>{n}</span>
          <span className="ml-auto font-mono text-[9.5px] text-ink-muted">{ty}</span>
        </div>
      ))}
      <div className="h-1.5" />
    </div>
  );
}

/* ─── 4. Assistant ─── */
const Q = 'How do I connect a database on my laptop?';
const A = [
  'The web version only reaches databases on the internet.',
  'For local ones, install the **Lexis desktop app**, then:',
  '1. Click **Add database**',
  '2. Enter host, port and password',
  '3. Press **Test**, then **Save**',
];
function AssistantScene({ t }: { t: number }) {
  const cam = camAt(t, [[0, CENTER], [900, CENTER], [1900, { k: 1.3, x: 760, y: 250 }], [5200, { k: 1.3, x: 760, y: 290 }], [6200, CENTER]]);
  const slide = p(t, 200, 900);
  return (
    <Camera cam={cam}>
      <Shell title="SQL console">
        <div className="flex h-full flex-col gap-2.5 p-3 opacity-60">
          <div className="h-12 rounded-[10px] border border-line bg-surface" />
          <div className="h-28 rounded-[10px] border border-line bg-surface" />
          <div className="flex-1 rounded-[10px] border border-line bg-surface" />
        </div>
      </Shell>
      <div className="absolute bottom-0 right-0 top-0 flex w-[300px] flex-col border-l border-line bg-surface shadow-e3" style={{ transform: `translateX(${(1 - slide) * 320}px)` }}>
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-ink text-[9px] text-surface">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="6.5" width="16" height="12.5" rx="4" /><path d="M9 11.5v2.5M15 11.5v2.5M12 3.5v3" /></svg>
          </span>
          <span className="text-[11.5px] font-medium text-ink">Lexis Assistant</span>
        </div>
        <div className="flex-1 space-y-3 p-3 text-[11px] leading-relaxed">
          {t > 1100 && <div className="ml-6 rounded-[10px] rounded-br-[3px] bg-muted px-2.5 py-1.5 text-ink" style={{ opacity: p(t, 1100, 1400) }}>{Q}</div>}
          {t > 1600 && t < 2700 && <div className="flex items-center gap-2 text-ink-muted"><LogoMark size={14} animated /> Thinking…</div>}
          {t >= 2700 && (
            <div className="space-y-1 text-ink-2">
              {A.map((line, i) => (
                <div key={i} style={{ opacity: p(t, 2700 + i * 350, 3000 + i * 350) }}>{bold(line)}</div>
              ))}
            </div>
          )}
        </div>
        <div className="border-t border-line p-2.5">
          <div className="flex items-center rounded-[8px] border border-line-strong px-2.5 py-1.5 text-[10.5px] text-ink-faint">Ask about Lexis… <span className="ml-auto flex h-5 w-5 items-center justify-center rounded-[5px] bg-ink text-surface"><ArrowUp size={10} /></span></div>
          <div className="mt-1.5 flex items-center gap-1 text-[9px] text-ink-faint"><Lock size={8} /> Only your messages are sent.</div>
        </div>
      </div>
    </Camera>
  );
}

function bold(s: string) {
  return s.split(/(\*\*[^*]+\*\*)/).map((part, i) => part.startsWith('**') ? <b key={i} className="font-medium text-ink">{part.slice(2, -2)}</b> : part);
}
