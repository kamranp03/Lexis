import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Database, Workflow, SquareTerminal, History, Moon, Sun, Home, Settings, LogOut,
  PanelLeftOpen, PanelLeftClose, ShieldCheck, ChevronsUpDown, Monitor, Download,
} from 'lucide-react';
import { DOWNLOAD_PAGE } from '../../lib/download';
import { DESKTOP, logout, onActivity } from '../../api/client';
import { useAppStore, type View } from '../../stores/appStore';
import { LogoMark } from '../brand/Logo';

const NAV: { id: View; icon: typeof Database; label: string }[] = [
  { id: 'databases', icon: Database, label: 'Databases' },
  { id: 'schema', icon: Workflow, label: 'Schema' },
  { id: 'console', icon: SquareTerminal, label: 'SQL console' },
  { id: 'history', icon: History, label: 'History' },
];

/**
 * Left sidebar. Collapsed it shows icons. Clicking an icon goes there and opens the sidebar;
 * open, it takes real space (the page moves right, nothing is hidden behind it) and stays open
 * while you switch sections. Clicking into the page (anywhere outside the sidebar) or Esc closes
 * it, and the page gets its full width back.
 * Top: logo + collapse. Middle: the four workspace pages. Bottom: Settings and the account menu.
 */
export function Rail() {
  const { view, setView } = useAppStore();
  const [expanded, setExpanded] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const busy = useBusy();

  useEffect(() => {
    if (!expanded) return;
    const onDown = (e: MouseEvent) => { if (!navRef.current?.contains(e.target as Node)) setExpanded(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) setExpanded(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [expanded]);

  /** Go there and keep the sidebar open, so you can move between sections. It closes when you click into the page. */
  const go = (v: View) => { setView(v); setExpanded(true); };

  return (
    // Takes real width in the layout, so the page beside it shrinks instead of being covered.
    <div className={`relative shrink-0 transition-[width] duration-200 ease-[var(--ease-out-quint)] ${expanded ? 'w-[228px]' : 'w-[60px]'}`} data-tour="rail">
      <nav
        ref={navRef}
        className={`flex h-full flex-col border-r border-line bg-surface py-3 ${expanded ? 'px-3' : 'px-2.5'}`}
        aria-label="Main"
      >
        {/* Brand */}
        <div className={`mb-5 flex h-9 items-center ${expanded ? 'gap-2.5 pl-1' : 'justify-center'}`}>
          {expanded ? (
            <>
              <span title={busy ? 'Working…' : undefined}><LogoMark size={28} animated={busy} /></span>
              <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">Lexis</span>
              <button className="icon-btn ml-auto" onClick={() => setExpanded(false)} title="Close sidebar (Esc)" aria-label="Close sidebar">
                <PanelLeftClose size={16} strokeWidth={1.75} />
              </button>
            </>
          ) : (
            <button onClick={() => setExpanded(true)} className="group relative flex h-9 w-9 items-center justify-center rounded-[9px]" title="Open sidebar" aria-label="Open sidebar">
              <span className="transition-opacity group-hover:opacity-0"><LogoMark size={28} animated={busy} /></span>
              <PanelLeftOpen size={17} strokeWidth={1.75} className="absolute text-ink-muted opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )}
        </div>

        {expanded && <div className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint">Workspace</div>}
        <div className="flex flex-col gap-0.5">
          {NAV.map(({ id, icon: Icon, label }) => (
            <NavButton key={id} tour={id} expanded={expanded} label={label} active={view === id} onClick={() => go(id)}>
              <Icon size={17} strokeWidth={1.75} />
            </NavButton>
          ))}
        </div>

        <div className="mt-auto flex flex-col gap-0.5">
          <NavButton tour="settings" expanded={expanded} label="Settings" active={view === 'settings' || view === 'ai'} onClick={() => go('settings')}>
            <Settings size={17} strokeWidth={1.75} />
          </NavButton>
          <div className="my-2 h-px bg-line" />
          <AccountMenu expanded={expanded} onOpen={() => setExpanded(true)} />
        </div>
      </nav>
    </div>
  );
}

function NavButton({ tour, expanded, label, active, onClick, children }: {
  tour: string; expanded: boolean; label: string; active: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button
      data-tour={`nav-${tour}`}
      onClick={onClick}
      title={expanded ? undefined : label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`relative flex h-9 shrink-0 items-center gap-3 rounded-[8px] text-[13.5px] transition-colors ${
        expanded ? 'w-full px-2.5' : 'w-10 justify-center'
      } ${active ? 'bg-muted font-medium text-ink' : 'text-ink-muted hover:bg-hover hover:text-ink'}`}
    >
      {active && <span className={`absolute top-2 h-5 w-[3px] rounded-r-full bg-accent ${expanded ? '-left-3' : '-left-2.5'}`} aria-hidden="true" />}
      <span className={`flex shrink-0 items-center justify-center ${active ? 'text-accent' : ''}`}>{children}</span>
      {expanded && <span className="truncate">{label}</span>}
    </button>
  );
}

/** Account row (web: email; desktop: this computer) with a menu of the less frequent actions. */
function AccountMenu({ expanded, onOpen }: { expanded: boolean; onOpen: () => void }) {
  const { user, darkMode, toggleDarkMode, setPrivacyOpen } = useAppStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const name = user?.email ?? 'This computer';
  const sub = user ? 'Lexis account' : 'Local workspace';
  const act = (fn: () => void) => () => { setOpen(false); fn(); };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => { if (!expanded) onOpen(); setOpen(!open); }}
        data-tour="account"
        aria-haspopup="menu"
        aria-expanded={open}
        title={expanded ? undefined : name}
        className={`flex items-center gap-2.5 rounded-[8px] transition-colors hover:bg-hover ${expanded ? 'w-full px-1.5 py-1.5' : 'h-10 w-10 justify-center'} ${open ? 'bg-hover' : ''}`}
      >
        <Avatar email={user?.email} />
        {expanded && (
          <>
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[12.5px] font-medium text-ink">{name}</span>
              <span className="block truncate text-[11px] text-ink-faint">{sub}</span>
            </span>
            <ChevronsUpDown size={14} className="shrink-0 text-ink-faint" />
          </>
        )}
      </button>

      {open && (
        <div role="menu" className="pop-enter absolute bottom-full left-0 z-50 mb-2 w-[230px] rounded-[10px] border border-line bg-surface p-1 shadow-e3">
          <div className="border-b border-line px-2.5 pb-2 pt-1.5">
            <div className="truncate text-[12.5px] font-medium text-ink">{name}</div>
            <div className="text-[11px] text-ink-faint">{sub}</div>
          </div>
          <div className="pt-1">
            <MenuItem icon={<ShieldCheck size={14} />} onClick={act(() => setPrivacyOpen(true))}>Your data & privacy</MenuItem>
            <MenuItem icon={darkMode ? <Sun size={14} /> : <Moon size={14} />} onClick={act(toggleDarkMode)}>{darkMode ? 'Light theme' : 'Dark theme'}</MenuItem>
            {!DESKTOP && <MenuItem icon={<Download size={14} />} onClick={act(openDownload)}>Get the desktop app</MenuItem>}
            {!DESKTOP && <MenuItem icon={<Home size={14} />} onClick={act(goToSite)}>Lexis website</MenuItem>}
          </div>
          {user && (
            <div className="mt-1 border-t border-line pt-1">
              <MenuItem icon={<LogOut size={14} />} onClick={act(logout)}>Log out</MenuItem>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const goToSite = () => window.location.assign('/');
const openDownload = () => window.open(DOWNLOAD_PAGE, '_blank', 'noopener');

function Avatar({ email }: { email?: string }) {
  if (!email) {
    return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-ink-muted"><Monitor size={14} /></span>;
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold uppercase text-surface">
      {email[0]}
    </span>
  );
}

function MenuItem({ icon, onClick, children }: { icon: ReactNode; onClick: () => void; children: ReactNode }) {
  return (
    <button role="menuitem" onClick={onClick} className="flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2.5 text-[12.5px] text-ink-2 hover:bg-hover">
      <span className="text-ink-muted">{icon}</span>{children}
    </button>
  );
}

/** True while any API request is running; waits 300 ms so quick requests don't flicker the logo. */
function useBusy() {
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => onActivity(setCount), []);
  useEffect(() => {
    if (count === 0) { const t = setTimeout(() => setBusy(false), 150); return () => clearTimeout(t); }
    const t = setTimeout(() => setBusy(true), 300);
    return () => clearTimeout(t);
  }, [count]);
  return busy;
}
