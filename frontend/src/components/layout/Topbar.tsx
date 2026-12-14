import { Workflow, SquareTerminal, History, Plus, ChevronRight } from 'lucide-react';
import { useAppStore, type View } from '../../stores/appStore';
import { engine } from '../../lib/engines';

const TITLES: Record<View, string> = {
  databases: 'Databases',
  schema: 'Schema',
  console: 'SQL Console',
  history: 'History',
  ai: 'AI Settings',
};

const TABS: { id: View; label: string; icon: typeof Workflow }[] = [
  { id: 'schema', label: 'ERD', icon: Workflow },
  { id: 'console', label: 'SQL', icon: SquareTerminal },
  { id: 'history', label: 'History', icon: History },
];

export function Topbar() {
  const { view, setView, activeConnection, setShowConnectionModal } = useAppStore();
  const inWorkspace = view !== 'databases';

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
      <nav className="flex min-w-0 items-center gap-1.5 text-[12.5px]">
        <button onClick={() => setView('databases')} className="text-ink-muted hover:text-ink">Workspace</button>
        {inWorkspace && activeConnection && (
          <>
            <ChevronRight size={13} className="text-ink-faint" />
            <span className="truncate text-ink-muted">{activeConnection.name}</span>
          </>
        )}
        <ChevronRight size={13} className="text-ink-faint" />
        <span className="font-medium text-ink">{TITLES[view]}</span>
      </nav>

      {inWorkspace && (
        <div className="seg ml-4">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} data-active={view === id} onClick={() => setView(id)}>
              <Icon size={13} strokeWidth={1.75} /> {label}
            </button>
          ))}
        </div>
      )}

      <div className="ml-auto flex items-center gap-2">
        {inWorkspace && activeConnection && (
          <span className="chip">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: engine(activeConnection.db_type).color }} />
            {engine(activeConnection.db_type).label}
          </span>
        )}
        {!inWorkspace && (
          <button className="btn btn-primary" onClick={() => setShowConnectionModal(true)}>
            <Plus size={14} /> Add database
          </button>
        )}
      </div>
    </header>
  );
}
