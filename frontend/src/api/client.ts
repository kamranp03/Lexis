import axios from 'axios';

// Dev: empty → Vite proxies /api to localhost:8000.
// Prod: set VITE_API_URL to the backend origin, e.g. https://lexis-api.onrender.com
const API_ORIGIN = import.meta.env.VITE_API_URL ?? '';
const api = axios.create({ baseURL: `${API_ORIGIN}/api` });

// --- Auth token (web mode) ---
const TOKEN_KEY = 'lexis-token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
/** Clear the session; AuthGate listens for this event and shows the login screen. */
export const logout = () => {
  localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event('lexis:logout'));
};
const authHeaders = (): Record<string, string> => {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
};

api.interceptors.request.use((config) => {
  Object.assign(config.headers, authHeaders());
  return config;
});
api.interceptors.response.use(undefined, (error) => {
  if (error?.response?.status === 401 && getToken()) logout();
  return Promise.reject(error);
});

// --- Types ---
export interface ConnectionConfig {
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  database?: string;
  uri?: string;
}

export interface Connection {
  id: number;
  name: string;
  db_type: 'postgresql' | 'mysql' | 'mongodb' | 'oracle';
  config: ConnectionConfig; // password never sent back; URI password shown as ****
  has_password?: boolean;
  created_at: string;
  last_used?: string;
}

export interface ConnectionCreate {
  name: string;
  db_type: string;
  config: ConnectionConfig;
}

export interface QueryResult {
  columns?: string[];
  rows?: Record<string, unknown>[];
  documents?: Record<string, unknown>[];
  row_count: number;
  execution_ms: number;
  db_type: string;
  error?: string;
  requires_confirmation?: boolean;
}

export interface HistoryEntry {
  id: number;
  connection_id: number;
  query_text: string;
  query_type: string;
  nl_prompt?: string;
  status: string;
  error_message?: string;
  execution_ms?: number;
  row_count?: number;
  is_favorite: boolean;
  created_at: string;
}

export interface TableInfo {
  name: string;
  type: string;
}

export interface TableDetail {
  name: string;
  columns: { name: string; type: string; nullable: boolean; default?: string }[];
  indexes: { name: string; definition?: string; keys?: Record<string, number> }[];
  foreign_keys: { column: string; references_table: string; references_column: string }[];
}

export interface Drivers {
  postgresql: boolean;
  mysql: boolean;
  mongodb: boolean;
  oracle: boolean;
}

// --- API functions ---
export const getDrivers = () => api.get<Drivers>('/connections/drivers').then(r => r.data);
export const getConnections = () => api.get<Connection[]>('/connections').then(r => r.data);
export const createConnection = (data: ConnectionCreate) => api.post<Connection>('/connections', data).then(r => r.data);
export const updateConnection = (id: number, data: Partial<ConnectionCreate>) => api.put<Connection>(`/connections/${id}`, data).then(r => r.data);
export const deleteConnection = (id: number) => api.delete(`/connections/${id}`);
export const testConnection = (id: number) => api.post<{ success: boolean; message: string }>(`/connections/${id}/test`).then(r => r.data);

export const executeQuery = (connection_id: number, query: string, confirm_dangerous = false) =>
  api.post<QueryResult>('/query/execute', { connection_id, query, confirm_dangerous }).then(r => r.data);

export const getTables = (connId: number) => api.get<TableInfo[]>(`/schema/${connId}/tables`).then(r => r.data);
export const getTableDetail = (connId: number, name: string) => api.get<TableDetail>(`/schema/${connId}/tables/${name}`).then(r => r.data);

export const getHistory = (params?: { connection_id?: number; favorites_only?: boolean; limit?: number; offset?: number }) =>
  api.get<HistoryEntry[]>('/history', { params }).then(r => r.data);
export const toggleFavorite = (id: number) => api.post<HistoryEntry>(`/history/${id}/favorite`).then(r => r.data);
export const deleteHistoryEntry = (id: number) => api.delete(`/history/${id}`);

// --- AI ---
export interface AIResponse {
  intent?: string;
  generated_query?: string;
  fixed_query?: string;
  explanation?: string;
  optimization?: string;
  executed_result?: QueryResult;
  error?: string;
}

export const aiNlToQuery = (connection_id: number, prompt: string, generate_only = false) =>
  api.post<AIResponse>('/ai/nl-to-query', { connection_id, prompt, generate_only }).then(r => r.data);

export const aiExplainResults = (connection_id: number, query: string, results: Record<string, unknown>[]) =>
  api.post<AIResponse>('/ai/explain-results', { connection_id, query, results }).then(r => r.data);

export const aiOptimize = (connection_id: number, query: string) =>
  api.post<AIResponse>('/ai/optimize', { connection_id, query }).then(r => r.data);

export const aiFixError = (connection_id: number, query: string, error: string) =>
  api.post<AIResponse>('/ai/fix-error', { connection_id, query, error }).then(r => r.data);

// --- AI settings ---
export type AIMode = 'cloud' | 'local' | 'own_key';
export type AIProvider = 'groq' | 'openai' | 'claude' | 'ollama';
export type OwnKeyProvider = 'openai' | 'claude' | 'groq';

export interface AISettings {
  mode: AIMode;
  own_key_provider: OwnKeyProvider;
  models: Record<AIProvider, string>;
  saved_keys: Record<OwnKeyProvider, string | null>; // "…abcd" or null
  cloud_usage: { used: number; limit: number }; // limit 0 = unlimited
  options: { cloud_available: boolean; local_allowed: boolean };
  providers: Record<AIProvider, { label: string; models: string[]; default_model: string; key_hint: string }>;
}

export interface AISettingsUpdate {
  mode: AIMode;
  own_key_provider?: OwnKeyProvider;
  model?: string;
  api_key?: string;
}

export interface AITestResult { ok: boolean; message: string; reply?: string; latency_ms?: number }

export interface OllamaStatus {
  installed: boolean;
  running: boolean;
  version: string | null;
  models: string[];
  recommended_model: string;
  has_recommended: boolean;
  download_url: string;
}

export interface OllamaPullProgress { status?: string; total?: number; completed?: number; error?: string }

export const getAISettings = () => api.get<AISettings>('/ai/settings').then(r => r.data);
export const updateAISettings = (data: AISettingsUpdate) => api.put<AISettings>('/ai/settings', data).then(r => r.data);
export const testAISettings = (data: AISettingsUpdate) => api.post<AITestResult>('/ai/settings/test', data).then(r => r.data);
export const deleteAIKey = (provider: OwnKeyProvider) => api.delete<AISettings>(`/ai/settings/keys/${provider}`).then(r => r.data);
export const getOllamaStatus = () => api.get<OllamaStatus>('/ai/ollama/status').then(r => r.data);

/** Download an Ollama model; calls onProgress for each progress line. Resolves when done. */
export async function pullOllamaModel(model: string, onProgress: (p: OllamaPullProgress) => void): Promise<void> {
  const res = await fetch(`${API_ORIGIN}/api/ai/ollama/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ model }),
  });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const p = JSON.parse(line) as OllamaPullProgress;
      if (p.error) throw new Error(p.error);
      onProgress(p);
    }
  }
}

/** Pull a readable message out of an axios error. */
export const errorMessage = (e: unknown): string => {
  const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return detail || (e instanceof Error ? e.message : 'Something went wrong');
};

// --- Auth ---
export type AppMode = 'desktop' | 'web';
export interface AuthUser { id: number; email: string }
export interface AuthSession { token: string; user: AuthUser }

export const getStatus = () => api.get<{ status: string; app_mode: AppMode }>('/status').then(r => r.data);
export const login = (email: string, password: string) => api.post<AuthSession>('/auth/login', { email, password }).then(r => r.data);
export const register = (email: string, password: string) => api.post<AuthSession>('/auth/register', { email, password }).then(r => r.data);
export const getMe = () => api.get<AuthUser>('/auth/me').then(r => r.data);
