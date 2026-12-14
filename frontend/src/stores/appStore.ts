import { create } from 'zustand';
import { getTableDetail, type AppMode, type AuthUser, type Connection, type QueryResult, type HistoryEntry, type TableInfo, type TableDetail } from '../api/client';

export type View = 'databases' | 'schema' | 'console' | 'history' | 'ai';

interface AppState {
  // Session: desktop = no login; web = logged-in user
  appMode: AppMode;
  user: AuthUser | null;
  setSession: (appMode: AppMode, user: AuthUser | null) => void;

  // Navigation
  view: View;
  setView: (v: View) => void;

  // Connections
  connections: Connection[];
  activeConnection: Connection | null;
  setConnections: (c: Connection[]) => void;
  setActiveConnection: (c: Connection | null) => void;

  // Query
  queryText: string;
  setQueryText: (q: string) => void;
  queryResult: QueryResult | null;
  setQueryResult: (r: QueryResult | null) => void;
  isExecuting: boolean;
  setIsExecuting: (v: boolean) => void;
  notes: string;
  setNotes: (n: string) => void;

  // Schema
  tables: TableInfo[];
  setTables: (t: TableInfo[]) => void;
  tablesLoading: boolean;
  setTablesLoading: (v: boolean) => void;
  tableDetails: Record<string, TableDetail>;
  setTableDetail: (name: string, d: TableDetail) => void;
  focusTable: string | null;
  setFocusTable: (t: string | null) => void;

  // History
  history: HistoryEntry[];
  setHistory: (h: HistoryEntry[]) => void;

  // Modal
  showConnectionModal: boolean;
  setShowConnectionModal: (v: boolean) => void;
  editingConnection: Connection | null;
  setEditingConnection: (c: Connection | null) => void;

  // Theme
  darkMode: boolean;
  toggleDarkMode: () => void;
}

const savedView = (localStorage.getItem('lexis-view') as View) || 'databases';

export const useAppStore = create<AppState>((set) => ({
  appMode: 'desktop',
  user: null,
  setSession: (appMode, user) => set({ appMode, user }),

  view: ['databases', 'schema', 'console', 'history', 'ai'].includes(savedView) ? savedView : 'databases',
  setView: (view) => { localStorage.setItem('lexis-view', view); set({ view }); },

  connections: [],
  activeConnection: null,
  setConnections: (connections) => set({ connections }),
  setActiveConnection: (activeConnection) => {
    if (activeConnection) localStorage.setItem('dbpro-active-conn', String(activeConnection.id));
    else localStorage.removeItem('dbpro-active-conn');
    set({ activeConnection, tables: [], tableDetails: {}, focusTable: null, queryResult: null, notes: '' });
  },

  queryText: '',
  setQueryText: (queryText) => set({ queryText }),
  queryResult: null,
  setQueryResult: (queryResult) => set({ queryResult }),
  isExecuting: false,
  setIsExecuting: (isExecuting) => set({ isExecuting }),
  notes: '',
  setNotes: (notes) => set({ notes }),

  tables: [],
  setTables: (tables) => set({ tables }),
  tablesLoading: false,
  setTablesLoading: (tablesLoading) => set({ tablesLoading }),
  tableDetails: {},
  setTableDetail: (name, d) => set((s) => ({ tableDetails: { ...s.tableDetails, [name]: d } })),
  focusTable: null,
  setFocusTable: (focusTable) => set({ focusTable }),

  history: [],
  setHistory: (history) => set({ history }),

  showConnectionModal: false,
  setShowConnectionModal: (showConnectionModal) => set({ showConnectionModal }),
  editingConnection: null,
  setEditingConnection: (editingConnection) => set({ editingConnection }),

  darkMode: localStorage.getItem('dbpro-dark') === 'true',
  toggleDarkMode: () => set((s) => {
    const next = !s.darkMode;
    localStorage.setItem('dbpro-dark', String(next));
    document.documentElement.classList.toggle('dark', next);
    return { darkMode: next };
  }),
}));

/** Load (and cache) a table's detail for the active connection. */
const inflight = new Map<string, Promise<TableDetail | null>>();
export async function ensureTableDetail(connId: number, name: string): Promise<TableDetail | null> {
  const st = useAppStore.getState();
  if (st.tableDetails[name]) return st.tableDetails[name];
  const key = `${connId}:${name}`;
  if (!inflight.has(key)) {
    inflight.set(key, getTableDetail(connId, name)
      .then((d) => {
        if (useAppStore.getState().activeConnection?.id === connId) useAppStore.getState().setTableDetail(name, d);
        return d;
      })
      .catch(() => null)
      .finally(() => inflight.delete(key)));
  }
  return inflight.get(key)!;
}
