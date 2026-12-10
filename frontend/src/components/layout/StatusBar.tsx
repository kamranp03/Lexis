import { useAppStore } from '../../stores/appStore';
import { engine, hostLabel } from '../../lib/engines';

export function StatusBar() {
  const { activeConnection, queryResult, isExecuting, connections, tables } = useAppStore();

  return (
    <footer className="flex h-7 shrink-0 select-none items-center gap-4 border-t border-line bg-surface px-4 text-[11px] text-ink-faint">
      {activeConnection ? (
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: engine(activeConnection.db_type).color }} />
          <span className="text-ink-muted">{activeConnection.name}</span>
          <span>·</span>
          <span>{hostLabel(activeConnection.config)}</span>
        </span>
      ) : (
        <span>No database selected</span>
      )}
      {activeConnection && <span className="tnum">{tables.length} objects</span>}

      <span className="ml-auto flex items-center gap-3 tnum">
        {isExecuting && <span className="text-accent">Running…</span>}
        {queryResult && !isExecuting && (queryResult.error
          ? <span className="text-neg">Last query failed</span>
          : <span>{queryResult.row_count} rows · {queryResult.execution_ms} ms</span>)}
        <span>{connections.length} connections</span>
        <span>UTF-8</span>
      </span>
    </footer>
  );
}
