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
import { SettingsView } from './views/SettingsView';
import { AssistantLauncher, AssistantPanel } from './components/assistant/Assistant';
import { PrivacyDialog } from './components/privacy/Privacy';
import { Onboarding } from './components/onboarding/Onboarding';
import { useAppStore, resolveDark } from './stores/appStore';
import { getConnections, getTables, getHistory, errorMessage } from './api/client';
import { toast } from './stores/toastStore';
import { friendlyDbError } from './lib/engines';
import { Toaster } from './components/ui/Toaster';

function App() {
  const view = useAppStore((s) => s.view);
  const darkMode = useAppStore((s) => s.darkMode);
  const activeId = useAppStore((s) => s.activeConnection?.id);
  const theme = useAppStore((s) => s.prefs.theme);
  const assistantOpen = useAppStore((s) => s.assistantOpen);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Theme "System": follow the OS while the app is open.
  useEffect(() => {
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => useAppStore.setState({ darkMode: resolveDark('system') });
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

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


  // Tables + history follow the active connection.
  useEffect(() => {
    if (!activeId) return;
    const { setTables, setTablesLoading, setHistory } = useAppStore.getState();
    setTablesLoading(true);
    getTables(activeId)
      .then((t) => { if (useAppStore.getState().activeConnection?.id === activeId) setTables(t); })
      .catch((e) => {
        setTables([]);
        const name = useAppStore.getState().activeConnection?.name ?? 'this database';
        if ((e as { response?: unknown })?.response) toast.error(`Couldn't open ${name}`, friendlyDbError(errorMessage(e)));
      })
      .finally(() => setTablesLoading(false));
    getHistory({ connection_id: activeId, limit: 100 }).then(setHistory).catch(() => setHistory([]));
  }, [activeId]);

  return (
    <div className="flex h-screen overflow-hidden bg-app text-ink-2">
      <Rail />
      {(view === 'schema' || view === 'console' || view === 'history') && <Explorer />}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main key={view} className="view-enter min-h-0 flex-1">
          {view === 'databases' && <DatabasesView />}
          {view === 'schema' && <SchemaView />}
          {view === 'console' && <ConsoleView />}
          {view === 'history' && <HistoryView />}
          {(view === 'settings' || view === 'ai') && <SettingsView />}
        </main>
        <StatusBar />
      </div>
      {assistantOpen && <AssistantPanel />}
      <AssistantLauncher />
      <ConnectionModal />
      <PrivacyDialog />
      <Toaster />
      <Onboarding />
    </div>
  );
}

export default App;
