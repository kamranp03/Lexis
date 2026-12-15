import { create } from 'zustand';
import { getTableDetail, type AppMode, type AuthUser, type Connection, type QueryResult, type HistoryEntry, type TableInfo, type TableDetail } from '../api/client';

// 'ai' is kept as an alias: it opens Settings on the AI section.
export type View = 'databases' | 'schema' | 'console' | 'history' | 'settings' | 'ai';
export type SettingsSection = 'general' | 'ai' | 'privacy' | 'account';
export type ThemePref = 'light' | 'dark' | 'system';

/** User preferences, saved per browser / app install. */
export interface Prefs {
  theme: ThemePref;
  editorFontSize: number;   // px
  autoRunNl: boolean;       // run read-only queries written from plain English
  shareRowsWithAI: boolean; // Explain may send the first 20 result rows to the AI
}

const PREFS_KEY = 'lexis-prefs';
const DEFAULT_PREFS: Prefs = { theme: 'light', editorFontSize: 13, autoRunNl: true, shareRowsWithAI: true };

function loadPrefs(): Prefs {
  let saved: Partial<Prefs> = {};
  try { saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch { /* ignore */ }
  // Older installs only stored a dark-mode flag.
  const legacyTheme: ThemePref = localStorage.getItem('dbpro-dark') === 'true' ? 'dark' : 'light';
  return { ...DEFAULT_PREFS, theme: legacyTheme, ...saved };
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
export const resolveDark = (theme: ThemePref) => theme === 'dark' || (theme === 'system' && systemDark());

interface AppState {
  // Session: desktop = no login; web = logged-in user
  appMode: AppMode;
  user: AuthUser | null;
  setSession: (appMode: AppMode, user: AuthUser | null) => void;

  // Navigation
  view: View;
  setView: (v: View) => void;
  settingsSection: SettingsSection;
  openSettings: (section: SettingsSection) => void;

  // Preferences
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;

  // Panels
  assistantOpen: boolean;
  setAssistantOpen: (v: boolean) => void;
  privacyOpen: boolean;
  setPrivacyOpen: (v: boolean) => void;
  tourOpen: boolean;
  setTourOpen: (v: boolean) => void;
  /** Settings > AI opens with this option selected (from the first-run AI prompt). */
  aiPreset: 'cloud' | 'local' | 'own_key' | null;
  setAIPreset: (m: 'cloud' | 'local' | 'own_key' | null) => void;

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

  // Theme (resolved from prefs.theme)
  darkMode: boolean;
  toggleDarkMode: () => void;
}

const VIEWS: View[] = ['databases', 'schema', 'console', 'history', 'settings'];
const storedView = localStorage.getItem('lexis-view') as View | null;
const savedView: View = storedView === 'ai' ? 'settings' : storedView && VIEWS.includes(storedView) ? storedView : 'databases';
const initialPrefs = loadPrefs();
const SECTIONS: SettingsSection[] = ['general', 'ai', 'privacy', 'account'];
const storedSection = localStorage.getItem('lexis-settings-section') as SettingsSection | null;

export const useAppStore = create<AppState>((set) => ({
  appMode: 'desktop',
  user: null,
  setSession: (appMode, user) => set({ appMode, user }),

  view: savedView,
  setView: (view) => {
    if (view === 'ai') { useAppStore.getState().openSettings('ai'); return; }
    localStorage.setItem('lexis-view', view);
    set({ view });
  },
  settingsSection: storedSection && SECTIONS.includes(storedSection) ? storedSection : 'general',
  openSettings: (settingsSection) => {
    localStorage.setItem('lexis-view', 'settings');
    localStorage.setItem('lexis-settings-section', settingsSection);
    set({ view: 'settings', settingsSection });
  },

  prefs: initialPrefs,
  setPrefs: (p) => set((s) => {
    const prefs = { ...s.prefs, ...p };
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    localStorage.setItem('lexis-theme', prefs.theme); // read by theme-init.js before the app loads
    const darkMode = resolveDark(prefs.theme);
    document.documentElement.classList.toggle('dark', darkMode);
    return { prefs, darkMode };
  }),

  assistantOpen: false,
  setAssistantOpen: (assistantOpen) => set({ assistantOpen }),
  privacyOpen: false,
  setPrivacyOpen: (privacyOpen) => set({ privacyOpen }),
  tourOpen: false,
  setTourOpen: (tourOpen) => set({ tourOpen }),
  aiPreset: null,
  setAIPreset: (aiPreset) => set({ aiPreset }),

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

  darkMode: resolveDark(initialPrefs.theme),
  toggleDarkMode: () => useAppStore.getState().setPrefs({ theme: useAppStore.getState().darkMode ? 'light' : 'dark' }),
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
