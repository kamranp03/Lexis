import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Minus, Maximize2, LayoutGrid, Table2, KeyRound, Link2, X, SquareTerminal,
  Hash, Copy, ArrowRight, ArrowLeft, Database, GripVertical,
} from 'lucide-react';
import { LogoLoader } from '../components/brand/Logo';
import { useAppStore, ensureTableDetail } from '../stores/appStore';
import type { TableDetail } from '../api/client';
import { primaryColumns, foreignColumns, shortType, tableColor } from '../lib/schema';
import { quoteIdent, selectQuery } from '../lib/engines';

const W = 288;
const HEAD = 40;
const COLHEAD = 28;
const ROW = 28;
const MAX_ROWS = 12;
const LIMIT = 40;

type Pos = Record<string, { x: number; y: number }>;
type Cam = { x: number; y: number; k: number };

function cardHeight(d?: TableDetail) {
  if (!d) return HEAD + COLHEAD + ROW * 2 + 8;
  const n = Math.min(d.columns.length, MAX_ROWS) + (d.columns.length > MAX_ROWS ? 1 : 0);
  return HEAD + COLHEAD + Math.max(n, 1) * ROW + 8;
}

function rowY(d: TableDetail | undefined, col: string) {
  const i = d ? d.columns.findIndex((c) => c.name === col) : -1;
  if (i < 0 || i >= MAX_ROWS) return HEAD / 2;
  return HEAD + COLHEAD + i * ROW + ROW / 2;
}

/** Related tables end up near each other: BFS from the most-connected table, then masonry columns. */
function autoLayout(names: string[], details: Record<string, TableDetail>): Pos {
  const adj = new Map<string, Set<string>>(names.map((n) => [n, new Set()]));
  for (const n of names) for (const fk of details[n]?.foreign_keys || []) {
    if (adj.has(fk.references_table) && fk.references_table !== n) {
      adj.get(n)!.add(fk.references_table); adj.get(fk.references_table)!.add(n);
    }
  }
  const byDegree = [...names].sort((a, b) => adj.get(b)!.size - adj.get(a)!.size);
  const order: string[] = []; const seen = new Set<string>();
  for (const start of byDegree) {
    if (seen.has(start)) continue;
    const queue = [start]; seen.add(start);
    while (queue.length) {
      const n = queue.shift()!; order.push(n);
      [...adj.get(n)!].sort((a, b) => adj.get(b)!.size - adj.get(a)!.size)
        .forEach((m) => { if (!seen.has(m)) { seen.add(m); queue.push(m); } });
    }
  }
  const cols = Math.max(1, Math.round(Math.sqrt(names.length * 1.3)));
  const heights = new Array(cols).fill(40);
  const out: Pos = {};
  for (const n of order) {
    const c = heights.indexOf(Math.min(...heights));
    out[n] = { x: 40 + c * (W + 110), y: heights[c] };
    heights[c] += cardHeight(details[n]) + 56;
  }
  return out;
}

export function SchemaView() {
  const { activeConnection, tables, tablesLoading, tableDetails, focusTable, setFocusTable, setQueryText, setView, setShowConnectionModal } = useAppStore();
  const connId = activeConnection?.id;
  const dbType = activeConnection?.db_type ?? '';

  const names = useMemo(() => tables.slice(0, LIMIT).map((t) => t.name), [tables]);
  const loaded = names.filter((n) => tableDetails[n]).length;
  const ready = names.length > 0 && loaded === names.length;

  const [pos, setPos] = useState<Pos>({});
  const [cam, setCam] = useState<Cam>({ x: 0, y: 0, k: 1 });
  const [hover, setHover] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; table: string } | null>(null);
  const [inspector, setInspector] = useState(true);
  const [panning, setPanning] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  // Selections made on the canvas itself shouldn't move the camera.
  const pickedOnCanvas = useRef(false);
  const pick = (t: string | null) => { if (t !== useAppStore.getState().focusTable) pickedOnCanvas.current = true; setFocusTable(t); };
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: 'pan' | 'card'; id?: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const storeKey = connId ? `lexis-erd-${connId}` : '';

  // Fetch every table's detail (bounded concurrency).
  useEffect(() => {
    if (!connId || names.length === 0) return;
    const queue = names.filter((n) => !useAppStore.getState().tableDetails[n]);
    const worker = async () => { while (queue.length) await ensureTableDetail(connId, queue.shift()!); };
    Promise.all([worker(), worker(), worker(), worker()]);
  }, [connId, names]);

  const fit = useCallback((p: Pos = pos) => {
    const box = boxRef.current; const keys = Object.keys(p);
    if (!box || keys.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const k of keys) {
      minX = Math.min(minX, p[k].x); minY = Math.min(minY, p[k].y);
      maxX = Math.max(maxX, p[k].x + W); maxY = Math.max(maxY, p[k].y + cardHeight(tableDetails[k]));
    }
    const { width, height } = box.getBoundingClientRect();
    const k = Math.min(1, Math.max(0.3, Math.min((width - 80) / (maxX - minX), (height - 120) / (maxY - minY))));
    setCam({ k, x: (width - (maxX - minX) * k) / 2 - minX * k, y: Math.max(56, (height - (maxY - minY) * k) / 2) - minY * k });
  }, [pos, tableDetails]);

  // Lay out once everything is loaded: saved positions win, new tables get auto-placed.
  const laidOutFor = useRef<string>('');
  useLayoutEffect(() => {
    if (!ready || laidOutFor.current === storeKey + names.join()) return;
    laidOutFor.current = storeKey + names.join();
    let saved: Pos = {};
    try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}'); } catch { /* ignore */ }
    const auto = autoLayout(names, tableDetails);
    const next: Pos = {};
    names.forEach((n) => { next[n] = saved[n] ?? auto[n]; });
    setPos(next); // eslint-disable-line react-hooks/set-state-in-effect -- one-time layout once sizes are known
    requestAnimationFrame(() => fit(next));
  }, [ready, names, storeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = (p: Pos) => { if (storeKey) localStorage.setItem(storeKey, JSON.stringify(p)); };

  const relayout = () => {
    const next = autoLayout(names, tableDetails);
    setPos(next); persist(next); fit(next);
  };

  // Bring a table chosen in the explorer into view.
  useEffect(() => {
    if (pickedOnCanvas.current) { pickedOnCanvas.current = false; return; }
    if (!focusTable || !pos[focusTable] || !boxRef.current) return;
    const { width, height } = boxRef.current.getBoundingClientRect();
    const p = pos[focusTable];
    setCam((c) => ({ ...c, x: width / 2 - (p.x + W / 2) * c.k - (inspector ? 140 : 0), y: height / 2 - (p.y + cardHeight(tableDetails[focusTable]) / 2) * c.k }));
  }, [focusTable]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wheel: pan; ctrl/cmd + wheel (or pinch): zoom around the cursor.
  useEffect(() => {
    const el = boxRef.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect(); const mx = e.clientX - r.left; const my = e.clientY - r.top;
        setCam((c) => {
          const k = Math.min(2, Math.max(0.25, c.k * Math.exp(-e.deltaY * 0.0025)));
          return { k, x: mx - ((mx - c.x) * k) / c.k, y: my - ((my - c.y) * k) / c.k };
        });
      } else {
        setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ready]);

  const zoomBy = (f: number) => {
    const r = boxRef.current?.getBoundingClientRect(); if (!r) return;
    const mx = r.width / 2, my = r.height / 2;
    setCam((c) => { const k = Math.min(2, Math.max(0.25, c.k * f)); return { k, x: mx - ((mx - c.x) * k) / c.k, y: my - ((my - c.y) * k) / c.k }; });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 3) {
      d.moved = true;
      if (d.kind === 'card' && d.id) setDragging(d.id); // lift the card only once it really moves
    }
    if (d.kind === 'pan') setCam((c) => ({ ...c, x: d.ox + dx, y: d.oy + dy }));
    else if (d.id) { const id = d.id; setPos((p) => ({ ...p, [id]: { x: d.ox + dx / cam.k, y: d.oy + dy / cam.k } })); }
  };
  const onPointerUp = () => {
    const d = drag.current; drag.current = null;
    if (d?.kind === 'card' && d.moved) setPos((p) => { persist(p); return p; });
    if (d?.kind === 'pan' && !d.moved) pick(null);
    setPanning(false);
    setDragging(null);
  };

  // Relations
  const edges = useMemo(() => {
    const out: { from: string; fromCol: string; to: string; toCol: string }[] = [];
    for (const n of names) for (const fk of tableDetails[n]?.foreign_keys || []) {
      if (pos[n] && pos[fk.references_table]) out.push({ from: n, fromCol: fk.column, to: fk.references_table, toCol: fk.references_column });
    }
    return out;
  }, [names, tableDetails, pos]);

  const active = hover ?? focusTable;
  const runQuery = (sql: string) => { setQueryText(sql); setView('console'); };

  if (!activeConnection) {
    return (
      <div className="dot-grid relative h-full">
        <Center>
          <Database size={28} strokeWidth={1.4} className="text-ink-faint" />
          <p className="mt-3 text-[13px] text-ink-muted">Select a database in the explorer to see its schema.</p>
          <button className="btn btn-outline mt-4" onClick={() => setShowConnectionModal(true)}><Plus size={14} /> New connection</button>
        </Center>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <div
        ref={boxRef}
        className="dot-grid relative min-w-0 flex-1 touch-none overflow-hidden select-none"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setMenu(null);
          drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: cam.x, oy: cam.y, moved: false };
          setPanning(true);
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{ cursor: panning ? 'grabbing' : 'default' }}
      >
        {/* Canvas */}
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }}>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1">
            {edges.map((e, i) => {
              const a = pos[e.from], b = pos[e.to];
              const sy = a.y + rowY(tableDetails[e.from], e.fromCol);
              const ty = b.y + rowY(tableDetails[e.to], e.toCol);
              let sx: number, tx: number, c1: number, c2: number;
              if (e.from === e.to) { sx = a.x + W; tx = a.x + W; c1 = sx + 60; c2 = tx + 60; }
              else if (b.x >= a.x + W + 24) { sx = a.x + W; tx = b.x; const m = (tx - sx) / 2; c1 = sx + m; c2 = tx - m; }
              else if (b.x + W + 24 <= a.x) { sx = a.x; tx = b.x + W; const m = (sx - tx) / 2; c1 = sx - m; c2 = tx + m; }
              else { sx = a.x + W; tx = b.x + W; const o = Math.max(sx, tx) + 56; c1 = o; c2 = o; }
              const on = active && (e.from === active || e.to === active);
              const dim = active && !on;
              const stroke = on ? 'var(--color-accent)' : 'var(--color-ink-faint)';
              return (
                <g key={i} opacity={dim ? 0.25 : 1}>
                  <path d={`M ${sx} ${sy} C ${c1} ${sy}, ${c2} ${ty}, ${tx} ${ty}`} fill="none" stroke={stroke} strokeWidth={on ? 1.75 : 1.25} />
                  <circle cx={sx} cy={sy} r={3} fill="var(--color-surface)" stroke={stroke} strokeWidth={1.5} />
                  <circle cx={tx} cy={ty} r={3} fill={stroke} />
                </g>
              );
            })}
          </svg>

          {ready && names.map((n) => pos[n] && (
            <TableCard
              key={n}
              name={n}
              detail={tableDetails[n]}
              color={tableColor(n, names)}
              x={pos[n].x}
              y={pos[n].y}
              selected={focusTable === n}
              related={!!active && active !== n && edges.some((e) => (e.from === active && e.to === n) || (e.to === active && e.from === n))}
              mongo={dbType === 'mongodb'}
              onEnter={() => setHover(n)}
              onLeave={() => setHover(null)}
              dragging={dragging === n}
              onCardDown={(e) => {
                // Press anywhere on a table and drag to move it; a click without moving just selects it.
                if (e.button !== 0) { e.stopPropagation(); return; }
                e.stopPropagation();
                setMenu(null);
                pick(n);
                drag.current = { kind: 'card', id: n, sx: e.clientX, sy: e.clientY, ox: pos[n].x, oy: pos[n].y, moved: false };
                boxRef.current?.setPointerCapture(e.pointerId);
              }}
              onContext={(e) => {
                e.preventDefault();
                const r = boxRef.current!.getBoundingClientRect();
                pick(n);
                setMenu({ x: e.clientX - r.left, y: e.clientY - r.top, table: n });
              }}
              onDoubleClick={() => runQuery(selectQuery(n, dbType))}
            />
          ))}
        </div>

        {/* Loading */}
        {!ready && (
          <Center>
            {tablesLoading || names.length > 0 ? (
              <>
                <LogoLoader label={`Reading schema${names.length ? ` · ${loaded} of ${names.length} tables` : '…'}`} />
                {names.length > 0 && (
                  <div className="mt-3 h-1 w-48 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-accent transition-[width]" style={{ width: `${(loaded / names.length) * 100}%` }} />
                  </div>
                )}
              </>
            ) : (
              <p className="text-[13px] text-ink-muted">This database has no tables yet.</p>
            )}
          </Center>
        )}

        {/* Top overlay */}
        {ready && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
            <div className="pointer-events-auto flex items-center gap-2 rounded-[8px] border border-line bg-surface px-3 py-1.5 text-[12px] text-ink-muted shadow-e1">
              <Table2 size={13} className="text-ink-faint" />
              <span className="tnum"><b className="font-medium text-ink">{names.length}</b> {dbType === 'mongodb' ? 'collections' : 'tables'}</span>
              <span className="text-line-strong">|</span>
              <span className="tnum"><b className="font-medium text-ink">{edges.length}</b> relations</span>
              {tables.length > LIMIT && <span className="text-ink-faint">· first {LIMIT} of {tables.length}</span>}
            </div>
            <div className="pointer-events-auto flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
              <button className="btn btn-outline btn-sm" onClick={relayout}><LayoutGrid size={13} /> Auto layout</button>
              {!inspector && <button className="btn btn-outline btn-sm" onClick={() => setInspector(true)}>Inspector</button>}
            </div>
          </div>
        )}

        {/* Zoom controls */}
        {ready && (
          <div className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-[8px] border border-line bg-surface p-0.5 shadow-e1" onPointerDown={(e) => e.stopPropagation()}>
            <button className="icon-btn h-7 w-7" onClick={() => zoomBy(1.2)} aria-label="Zoom in"><Plus size={14} /></button>
            <span className="w-11 text-center text-[11.5px] text-ink-muted tnum">{Math.round(cam.k * 100)}%</span>
            <button className="icon-btn h-7 w-7" onClick={() => zoomBy(1 / 1.2)} aria-label="Zoom out"><Minus size={14} /></button>
            <span className="mx-0.5 h-4 w-px bg-line" />
            <button className="icon-btn h-7 w-7" onClick={() => fit()} aria-label="Fit to screen" title="Fit to screen"><Maximize2 size={13} /></button>
          </div>
        )}
        {ready && (
          <div className="absolute bottom-3.5 right-3 text-[11px] text-ink-faint">Drag a table to move it · Drag empty space to pan · Ctrl + scroll to zoom · Double-click to query</div>
        )}

        {/* Context menu */}
        {menu && (
          <div className="absolute z-30 w-52 rounded-[10px] border border-line bg-surface p-1 shadow-e3" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
            <Item icon={<SquareTerminal size={13} />} kbd="↵" onClick={() => { setMenu(null); runQuery(selectQuery(menu.table, dbType)); }}>Query rows</Item>
            {dbType !== 'mongodb' && (
              <Item icon={<Hash size={13} />} onClick={() => { setMenu(null); runQuery(`SELECT COUNT(*) AS total FROM ${quoteIdent(menu.table, dbType)}${dbType === 'oracle' ? '' : ';'}`); }}>Count rows</Item>
            )}
            <Item icon={<Copy size={13} />} onClick={() => { navigator.clipboard?.writeText(menu.table); setMenu(null); }}>Copy name</Item>
            <div className="my-1 h-px bg-line" />
            <Item icon={<Table2 size={13} />} onClick={() => { setInspector(true); setMenu(null); }}>Inspect table</Item>
          </div>
        )}
      </div>

      {inspector && focusTable && tableDetails[focusTable] && (
        <Inspector
          name={focusTable}
          detail={tableDetails[focusTable]}
          all={tableDetails}
          color={tableColor(focusTable, names)}
          dbType={dbType}
          onClose={() => setInspector(false)}
          onSelect={(t) => setFocusTable(t)}
          onQuery={runQuery}
        />
      )}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>;
}

function Item({ icon, children, onClick, kbd }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; kbd?: string }) {
  return (
    <button onClick={onClick} className="flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-[12.5px] text-ink-2 hover:bg-hover">
      <span className="text-ink-muted">{icon}</span>{children}
      {kbd && <span className="kbd ml-auto">{kbd}</span>}
    </button>
  );
}

function TableCard({ name, detail, color, x, y, selected, related, dragging, mongo, onEnter, onLeave, onCardDown, onContext, onDoubleClick }: {
  name: string; detail?: TableDetail; color: string; x: number; y: number; selected: boolean; related: boolean; dragging: boolean; mongo: boolean;
  onEnter: () => void; onLeave: () => void; onCardDown: (e: React.PointerEvent) => void;
  onContext: (e: React.MouseEvent) => void; onDoubleClick: () => void;
}) {
  const pks = detail ? primaryColumns(detail) : new Set<string>();
  const fks = detail ? foreignColumns(detail) : new Map();
  const cols = detail?.columns ?? [];

  return (
    <div
      className={`group absolute overflow-hidden rounded-[10px] bg-surface ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      style={{
        left: x, top: y, width: W,
        zIndex: dragging ? 20 : selected ? 10 : 1,
        border: `1px solid ${selected ? color : related ? 'var(--color-accent-line)' : 'var(--color-line-strong)'}`,
        boxShadow: dragging
          ? `0 0 0 3px ${color}22, var(--shadow-e3)`
          : selected ? `0 0 0 3px ${color}26, var(--shadow-e2)` : 'var(--shadow-e2)',
        transform: dragging ? 'scale(1.012)' : undefined,
        transition: 'box-shadow .15s, transform .15s, border-color .15s',
      }}
      onPointerDown={onCardDown}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onContextMenu={onContext}
      onDoubleClick={onDoubleClick}
    >
      {/* Header: tinted with the table's colour, solid strip on top */}
      <div
        className="flex items-center gap-2 border-b border-line px-3"
        style={{ height: HEAD, background: `color-mix(in srgb, ${color} 9%, var(--color-surface))`, boxShadow: `inset 0 3px 0 ${color}` }}
      >
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-white" style={{ background: color }}>
          <Table2 size={11} strokeWidth={2} />
        </span>
        <span className="truncate text-[13px] font-medium text-ink">{name}</span>
        <span className="ml-auto text-[11px] text-ink-faint tnum">{cols.length}</span>
        <GripVertical size={13} className="-mr-1 shrink-0 text-ink-faint opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
      </div>
      <div>
        <div className="grid grid-cols-[minmax(0,1fr)_96px_34px] items-center gap-2 border-b border-line px-3 text-[10.5px] font-medium uppercase tracking-[0.04em] text-ink-faint" style={{ height: COLHEAD }}>
          <span>Name</span><span>Type</span><span className="text-right">{mongo ? '' : 'Null'}</span>
        </div>
        {cols.slice(0, MAX_ROWS).map((c) => {
          const pk = pks.has(c.name); const fk = fks.get(c.name);
          return (
            <div key={c.name} className="grid grid-cols-[minmax(0,1fr)_96px_34px] items-center gap-2 px-3 text-[12px] hover:bg-subtle" style={{ height: ROW }} title={fk ? `${c.name} → ${fk.table}.${fk.column}` : `${c.name} · ${c.type}`}>
              <span className="flex min-w-0 items-center gap-1.5">
                {pk ? <KeyRound size={11} className="shrink-0 text-[#d99a14]" /> : fk ? <Link2 size={11} className="shrink-0 text-accent" /> : <span className="w-[11px] shrink-0" />}
                <span className={`truncate ${pk ? 'font-medium text-ink' : 'text-ink-2'}`}>{c.name}</span>
              </span>
              <span className="truncate font-mono text-[11px] text-ink-muted">{shortType(c.type)}</span>
              <span className="text-right text-[11px] text-ink-faint">{mongo ? '' : c.nullable ? 'Yes' : 'No'}</span>
            </div>
          );
        })}
        {cols.length > MAX_ROWS && (
          <div className="flex items-center px-3 text-[11.5px] text-ink-faint" style={{ height: ROW }}>+ {cols.length - MAX_ROWS} more columns</div>
        )}
        {cols.length === 0 && <div className="flex items-center px-3 text-[11.5px] text-ink-faint" style={{ height: ROW }}>No columns</div>}
        <div style={{ height: 8 }} />
      </div>
    </div>
  );
}

function Inspector({ name, detail, all, color, dbType, onClose, onSelect, onQuery }: {
  name: string; detail: TableDetail; all: Record<string, TableDetail>; color: string; dbType: string;
  onClose: () => void; onSelect: (t: string) => void; onQuery: (sql: string) => void;
}) {
  const [tab, setTab] = useState<'columns' | 'relations' | 'indexes'>('columns');
  const pks = primaryColumns(detail);
  const incoming = Object.entries(all).flatMap(([t, d]) => (d.foreign_keys || []).filter((f) => f.references_table === name).map((f) => ({ table: t, column: f.column, target: f.references_column })));

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-surface">
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <span className="h-3 w-3 rounded-[3px]" style={{ background: color }} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium text-ink">{name}</div>
          <div className="text-[11px] text-ink-faint">{detail.columns.length} columns · {detail.indexes.length} indexes</div>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close inspector"><X size={14} /></button>
      </div>
      <div className="flex gap-4 border-b border-line px-4 text-[12px]">
        {(['columns', 'relations', 'indexes'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 py-2 capitalize ${tab === t ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>{t}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {tab === 'columns' && detail.columns.map((c) => (
          <div key={c.name} className="rounded-[6px] px-2 py-1.5 hover:bg-subtle">
            <div className="flex items-center gap-1.5 text-[12.5px]">
              {pks.has(c.name) && <KeyRound size={11} className="text-[#d99a14]" />}
              <span className="text-ink-2">{c.name}</span>
              <span className="ml-auto font-mono text-[11px] text-ink-muted">{shortType(c.type)}</span>
            </div>
            <div className="mt-0.5 flex gap-2 text-[11px] text-ink-faint">
              {dbType !== 'mongodb' && <span>{c.nullable ? 'nullable' : 'not null'}</span>}
              {c.default && <span className="truncate font-mono">default {String(c.default)}</span>}
            </div>
          </div>
        ))}
        {tab === 'relations' && (
          <div className="space-y-4 p-2">
            <RelList title="References" empty="No outgoing foreign keys." items={detail.foreign_keys.map((f) => ({ key: f.column, label: <>{f.column} <ArrowRight size={11} className="inline text-ink-faint" /> {f.references_table}.{f.references_column}</>, table: f.references_table }))} onSelect={onSelect} />
            <RelList title="Referenced by" empty="Nothing references this table." items={incoming.map((r) => ({ key: r.table + r.column, label: <>{r.table}.{r.column} <ArrowLeft size={11} className="inline text-ink-faint" /> {r.target}</>, table: r.table }))} onSelect={onSelect} />
          </div>
        )}
        {tab === 'indexes' && (detail.indexes.length ? detail.indexes.map((i) => (
          <div key={i.name} className="rounded-[6px] px-2 py-1.5 hover:bg-subtle">
            <div className="text-[12.5px] text-ink-2">{i.name}</div>
            {(i.definition || i.keys) && <div className="mt-0.5 break-all font-mono text-[10.5px] leading-relaxed text-ink-faint">{i.definition || JSON.stringify(i.keys)}</div>}
          </div>
        )) : <p className="p-2 text-[12px] text-ink-faint">No indexes.</p>)}
      </div>
      <div className="flex gap-2 border-t border-line p-3">
        <button className="btn btn-primary flex-1" onClick={() => onQuery(selectQuery(name, dbType))}><SquareTerminal size={13} /> Query rows</button>
        <button className="btn btn-outline" onClick={() => navigator.clipboard?.writeText(name)} title="Copy name"><Copy size={13} /></button>
      </div>
    </aside>
  );
}

function RelList({ title, empty, items, onSelect }: { title: string; empty: string; items: { key: string; label: React.ReactNode; table: string }[]; onSelect: (t: string) => void }) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-ink-faint">{title}</div>
      {items.length === 0 ? <p className="text-[12px] text-ink-faint">{empty}</p> : items.map((i) => (
        <button key={i.key} onClick={() => onSelect(i.table)} className="block w-full truncate rounded-[6px] px-2 py-1.5 text-left font-mono text-[11.5px] text-ink-2 hover:bg-hover">{i.label}</button>
      ))}
    </div>
  );
}
