import { useEffect } from 'react';
import { Rail } from './components/layout/Rail';
import { Explorer } from './components/layout/Explorer';
import { Topbar } from './components/layout/Topbar';
import { StatusBar } from './components/layout/StatusBar';
import { ConnectionModal } from './components/connections/ConnectionModal';
import { DatabasesView } from './views/DatabasesView';
import { SchemaView } from './views/SchemaView';
import { ConsoleView } from './views/ConsoleView';
import { HistoryView } from './views/HistoryView';
import { AISettingsView } from './views/AISettingsView';
import { useAppStore } from './stores/appStore';
import { getConnections, getTables, getHistory, getAISettings, DESKTOP } from './api/client';
import { AI_CHOSEN_KEY } from './views/AISettingsView';

function App() {
  const view = useAppStore((s) => s.view);
  const darkMode = useAppStore((s) => s.darkMode);
  const activeId = useAppStore((s) => s.activeConnection?.id);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Load saved connections once, restoring the last one used.
  useEffect(() => {
    const { setConnections, setActiveConnection } = useAppStore.getState();
    getConnections().then((list) => {
      setConnections(list);
      const savedId = localStorage.getItem('dbpro-active-conn');
      const found = savedId ? list.find((c) => c.id === Number(savedId)) : undefined;
      if (found) setActiveConnection(found);
    }).catch(console.error);
  }, []);

  // Desktop first launch: Cloud AI needs a sign-in, so ask the user to pick an AI option.
  useEffect(() => {
    if (!DESKTOP || localStorage.getItem(AI_CHOSEN_KEY)) return;
    getAISettings().then((s) => {
      if (s.mode === 'cloud' && s.cloud_account) localStorage.setItem(AI_CHOSEN_KEY, '1');
      else useAppStore.getState().setView('ai');
    }).catch(console.error);
  }, []);

  // Tables + history follow the active connection.
  useEffect(() => {
    if (!activeId) return;
    const { setTables, setTablesLoading, setHistory } = useAppStore.getState();
    setTablesLoading(true);
    getTables(activeId)
      .then((t) => { if (useAppStore.getState().activeConnection?.id === activeId) setTables(t); })
      .catch(() => setTables([]))
      .finally(() => setTablesLoading(false));
    getHistory({ connection_id: activeId, limit: 100 }).then(setHistory).catch(() => setHistory([]));
  }, [activeId]);

  return (
    <div className="flex h-screen overflow-hidden bg-app text-ink-2">
      <Rail />
      {view !== 'databases' && view !== 'ai' && <Explorer />}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="min-h-0 flex-1">
          {view === 'databases' && <DatabasesView />}
          {view === 'schema' && <SchemaView />}
          {view === 'console' && <ConsoleView />}
          {view === 'history' && <HistoryView />}
          {view === 'ai' && <AISettingsView />}
        </main>
        <StatusBar />
      </div>
      <ConnectionModal />
    </div>
  );
}

export default App;
