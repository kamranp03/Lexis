import { Database, Workflow, SquareTerminal, History, Moon, Sun, Home, Sparkles, LogOut } from 'lucide-react';
import { logout } from '../../api/client';
import { useAppStore, type View } from '../../stores/appStore';
import { LogoMark } from '../brand/Logo';

const items: { id: View; icon: typeof Database; label: string }[] = [
  { id: 'databases', icon: Database, label: 'Databases' },
  { id: 'schema', icon: Workflow, label: 'Schema diagram' },
  { id: 'console', icon: SquareTerminal, label: 'SQL console' },
  { id: 'history', icon: History, label: 'Query history' },
  { id: 'ai', icon: Sparkles, label: 'AI settings' },
];

export function Rail() {
  const { view, setView, darkMode, toggleDarkMode, user } = useAppStore();

  return (
    <nav className="flex w-[56px] shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-3">
      <a href="/" title="Lexis home" className="mb-3 rounded-[8px]">
        <LogoMark size={28} />
      </a>

      {items.map(({ id, icon: Icon, label }) => {
        const active = view === id;
        return (
          <button
            key={id}
            onClick={() => setView(id)}
            title={label}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={`relative flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors ${
              active ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-hover hover:text-ink'
            }`}
          >
            <Icon size={17} strokeWidth={1.75} />
          </button>
        );
      })}

      <div className="mt-auto flex flex-col items-center gap-1">
        {user && (
          <button onClick={logout} title={`Log out (${user.email})`} aria-label="Log out" className="icon-btn h-9 w-9">
            <LogOut size={16} strokeWidth={1.75} />
          </button>
        )}
        <a href="/" title="Back to site" aria-label="Back to site" className="icon-btn h-9 w-9">
          <Home size={16} strokeWidth={1.75} />
        </a>
        <button onClick={toggleDarkMode} title={darkMode ? 'Light theme' : 'Dark theme'} aria-label="Toggle theme" className="icon-btn h-9 w-9">
          {darkMode ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
        </button>
      </div>
    </nav>
  );
}
