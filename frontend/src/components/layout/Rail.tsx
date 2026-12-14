import { useState, type ReactNode } from 'react';
import { Database, Workflow, SquareTerminal, History, Moon, Sun, Home, Bot, LogOut, PanelLeftOpen, PanelLeftClose } from 'lucide-react';
import { DESKTOP, logout } from '../../api/client';
import { useAppStore, type View } from '../../stores/appStore';
import { LogoMark } from '../brand/Logo';

const items: { id: View; icon: typeof Database; label: string }[] = [
  { id: 'databases', icon: Database, label: 'Databases' },
  { id: 'schema', icon: Workflow, label: 'Schema diagram' },
  { id: 'console', icon: SquareTerminal, label: 'SQL console' },
  { id: 'history', icon: History, label: 'Query history' },
  { id: 'ai', icon: Bot, label: 'AI settings' },
];

const EXPANDED_KEY = 'lexis-rail-expanded';

/** Left sidebar: icons only, or wide with names (remembered per browser / app). */
export function Rail() {
  const { view, setView, darkMode, toggleDarkMode, user } = useAppStore();
  const [expanded, setExpanded] = useState(() => localStorage.getItem(EXPANDED_KEY) === '1');

  const toggle = () => {
    localStorage.setItem(EXPANDED_KEY, expanded ? '0' : '1');
    setExpanded(!expanded);
  };

  return (
    <nav
      className={`flex shrink-0 flex-col gap-1 border-r border-line bg-surface px-2.5 py-3 transition-[width] duration-150 ${expanded ? 'w-[196px]' : 'w-[56px]'}`}
      aria-label="Main"
    >
      <div className={`mb-3 flex items-center gap-2.5 ${expanded ? 'px-1' : 'justify-center'}`}>
        <LogoMark size={28} />
        {expanded && <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">Lexis</span>}
      </div>

      {items.map(({ id, icon: Icon, label }) => (
        <RailButton key={id} expanded={expanded} label={label} active={view === id} onClick={() => setView(id)}>
          <Icon size={17} strokeWidth={1.75} />
        </RailButton>
      ))}

      <div className="mt-auto flex flex-col gap-1">
        {user && (
          <RailButton expanded={expanded} label="Log out" title={`Log out (${user.email})`} onClick={logout}>
            <LogOut size={16} strokeWidth={1.75} />
          </RailButton>
        )}
        {/* The website's home page; the desktop app has none */}
        {!DESKTOP && (
          <RailButton expanded={expanded} label="Back to site" onClick={() => { window.location.href = '/'; }}>
            <Home size={16} strokeWidth={1.75} />
          </RailButton>
        )}
        <RailButton expanded={expanded} label={darkMode ? 'Light theme' : 'Dark theme'} onClick={toggleDarkMode}>
          {darkMode ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
        </RailButton>
        <RailButton expanded={expanded} label={expanded ? 'Collapse sidebar' : 'Expand sidebar'} onClick={toggle}>
          {expanded ? <PanelLeftClose size={16} strokeWidth={1.75} /> : <PanelLeftOpen size={16} strokeWidth={1.75} />}
        </RailButton>
      </div>
    </nav>
  );
}

function RailButton({ expanded, label, title, active = false, onClick, children }: {
  expanded: boolean; label: string; title?: string; active?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title ?? (expanded ? undefined : label)}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`flex h-9 shrink-0 items-center gap-2.5 rounded-[8px] text-[13px] transition-colors ${
        expanded ? 'w-full px-2.5' : 'w-9 justify-center'
      } ${active ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-hover hover:text-ink'}`}
    >
      <span className="flex shrink-0 items-center justify-center">{children}</span>
      {expanded && <span className="truncate">{label}</span>}
    </button>
  );
}
