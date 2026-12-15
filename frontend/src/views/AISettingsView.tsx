import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Cloud, Cpu, KeyRound, Check, Circle, Download, RefreshCw, ExternalLink } from 'lucide-react';
import { LogoLoader } from '../components/brand/Logo';
import { Notice } from '../components/ui/controls';
import { toast } from '../stores/toastStore';
import { useAppStore } from '../stores/appStore';
import {
  getAISettings, updateAISettings, testAISettings, deleteAIKey, getOllamaStatus, pullOllamaModel, errorMessage,
  cloudLogin, cloudLogout, installOllama, openExternal, LEXIS_WEB_URL,
  type AISettings, type AIMode, type AIProvider, type OwnKeyProvider, type OllamaStatus,
} from '../api/client';

const OWN_KEY_PROVIDERS: OwnKeyProvider[] = ['openai', 'claude', 'groq'];

const MODES: { id: AIMode; title: string; desc: string; icon: typeof Cloud }[] = [
  { id: 'cloud', title: 'Lexis Cloud AI', desc: 'Fast and capable. Nothing to set up.', icon: Cloud },
  { id: 'local', title: 'Private Local AI', desc: 'Runs on your computer with Ollama. Works offline; nothing leaves your machine.', icon: Cpu },
  { id: 'own_key', title: 'My own API key', desc: 'Use your OpenAI, Claude or Groq key. No Lexis limits.', icon: KeyRound },
];

const providerFor = (mode: AIMode, own: OwnKeyProvider): AIProvider | null =>
  mode === 'local' ? 'ollama' : mode === 'own_key' ? own : null;

const formatBytes = (n?: number) => (n ? `${(n / 1e9).toFixed(2)} GB` : '');

/** Desktop: set once the user picked an AI option (first-launch prompt). */
export const AI_CHOSEN_KEY = 'lexis-ai-chosen';
const markChosen = () => localStorage.setItem(AI_CHOSEN_KEY, '1');

const MODEL_SIZES: Record<string, string> = { 'qwen2.5-coder:7b': 'about 4.7 GB', 'qwen2.5-coder:3b': 'about 1.9 GB' };

export function AISettingsView() {
  const [settings, setSettings] = useState<AISettings | null>(null);
  const [mode, setMode] = useState<AIMode>('cloud');
  const [ownProvider, setOwnProvider] = useState<OwnKeyProvider>('openai');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [firstRun] = useState(() => !localStorage.getItem(AI_CHOSEN_KEY));

  const presetRef = useRef(useAppStore.getState().aiPreset);
  useEffect(() => { if (presetRef.current) useAppStore.getState().setAIPreset(null); }, []);

  const load = useCallback((s: AISettings) => {
    // Coming from the first-run AI prompt: start on the option the user picked there
    // (kept in a ref so a second load, e.g. StrictMode, doesn't lose it; cleared once the user acts).
    const m = presetRef.current ?? s.mode;
    setSettings(s);
    setMode(m);
    setOwnProvider(s.own_key_provider);
    const p = providerFor(m, s.own_key_provider);
    setModel(p ? s.models[p] : '');
    setApiKey('');
  }, []);

  useEffect(() => {
    getAISettings().then(load).catch((e) => setNotice({ ok: false, text: errorMessage(e) }));
  }, [load]);

  if (!settings) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        {notice ? <Notice tone="error">{notice.text}</Notice> : <LogoLoader label="Loading AI settings" />}
      </div>
    );
  }

  const provider = providerFor(mode, ownProvider);
  const meta = provider ? settings.providers[provider] : null;
  const savedKey = mode === 'own_key' ? settings.saved_keys[ownProvider] : null;
  const payload = { mode, own_key_provider: ownProvider, model: model.trim(), api_key: apiKey.trim() };
  const usage = settings.cloud_usage;

  const pickMode = (m: AIMode) => {
    presetRef.current = null;
    setMode(m); setNotice(null);
    const p = providerFor(m, ownProvider);
    setModel(p ? settings.models[p] : '');
  };
  const pickProvider = (p: OwnKeyProvider) => {
    setOwnProvider(p); setNotice(null); setApiKey('');
    setModel(settings.models[p]);
  };

  const runTest = async () => {
    setBusy('test');
    try {
      const r = await testAISettings(payload);
      if (r.ok) toast.success('AI is working', `${r.message}${r.latency_ms ? ` (${(r.latency_ms / 1000).toFixed(1)}s)` : ''}`);
      else toast.error('Test failed', r.message);
    } catch (e) { toast.error('Test failed', errorMessage(e)); }
    setBusy(null);
  };

  const save = async () => {
    presetRef.current = null;
    setBusy('save'); setNotice(null);
    try { load(await updateAISettings(payload)); markChosen(); toast.success('AI settings saved', 'All AI features now use this option.'); }
    catch (e) { toast.error("Couldn't save AI settings", errorMessage(e)); }
    setBusy(null);
  };

  const removeKey = async () => {
    try { load(await deleteAIKey(ownProvider)); toast.success('API key removed'); }
    catch (e) { toast.error("Couldn't remove the key", errorMessage(e)); }
  };

  return (
    <div>
      {firstRun && settings.options.local_allowed && (
        <div className="mb-5"><Notice tone="info"><b className="font-medium text-ink">Welcome to Lexis.</b> Pick how the AI should work. You can change it any time here.</Notice></div>
      )}

      {/* 1. Mode */}
      <div role="radiogroup" aria-label="AI option" className="flex flex-col gap-2">
        {MODES.map((m) => {
          const disabled = m.id === 'local' && !settings.options.local_allowed;
          const selected = mode === m.id;
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => pickMode(m.id)}
              className={`flex items-start gap-3.5 rounded-[12px] border bg-surface p-4 text-left transition-[border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-55 ${
                selected ? 'border-accent shadow-[0_0_0_3px_var(--color-accent-soft)]' : 'border-line hover:border-line-strong'
              }`}
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] ${selected ? 'bg-accent-soft text-accent' : 'bg-muted text-ink-muted'}`}>
                <Icon size={17} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-[13.5px] font-medium text-ink">{m.title}</span>
                  {settings.mode === m.id && <span className="rounded-full bg-pos-bg px-1.5 py-px text-[10.5px] font-medium text-pos">Active</span>}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-muted">
                  {disabled ? 'Available in the desktop app.' : m.desc}
                  {m.id === 'cloud' && !settings.options.cloud_available && ' Not available on this server.'}
                </span>
                {m.id === 'cloud' && settings.options.cloud_available && !!usage.limit && usage.used !== null && (
                  <span className="mt-2.5 flex items-center gap-2.5">
                    <span className="h-1 w-32 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} />
                    </span>
                    <span className="text-[11.5px] text-ink-faint tnum">{usage.used} of {usage.limit} used today</span>
                  </span>
                )}
              </span>
              <span className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-accent bg-accent' : 'border-line-strong'}`}>
                {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. Details for the chosen mode */}
      {mode === 'cloud' && settings.options.cloud_needs_login && (
        <CloudAccount
          account={settings.cloud_account}
          onChange={(s) => { load(s); if (s.cloud_account) { markChosen(); toast.success('Signed in', 'Lexis Cloud AI is active.'); } }}
        />
      )}
      {mode === 'local' && <OllamaSetup onReady={(m) => setModel(m)} />}

      {(mode === 'own_key' || meta) && (
        <div className="card mt-3 flex flex-col gap-4 p-4">
          {mode === 'own_key' && (
            <div className="grid grid-cols-[180px_1fr] gap-3">
              <div>
                <label className="label" htmlFor="ai-provider">Provider</label>
                <select id="ai-provider" className="field" value={ownProvider} onChange={(e) => pickProvider(e.target.value as OwnKeyProvider)}>
                  {OWN_KEY_PROVIDERS.map((p) => <option key={p} value={p}>{settings.providers[p].label}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ai-key">API key</label>
                <input
                  id="ai-key" className="field font-mono" type="password" autoComplete="off" spellCheck={false} value={apiKey}
                  onChange={(e) => { setApiKey(e.target.value); }}
                  placeholder={savedKey ? `Saved key ${savedKey}. Leave empty to keep it.` : meta?.key_hint}
                />
                {savedKey && <button className="mt-1.5 text-[12px] text-ink-muted underline decoration-line-strong hover:text-neg" onClick={removeKey}>Remove saved key</button>}
              </div>
            </div>
          )}
          {meta && (
            <div>
              <label className="label" htmlFor="ai-model">Model</label>
              <input id="ai-model" className="field" list="ai-model-options" value={model} onChange={(e) => { setModel(e.target.value); }} placeholder={`Default: ${meta.default_model}`} />
              <datalist id="ai-model-options">{meta.models.map((m) => <option key={m} value={m} />)}</datalist>
            </div>
          )}
        </div>
      )}

      {/* 3. Test + save */}
      <div className="mt-5 flex items-center gap-2">
        <button className="btn btn-outline" onClick={runTest} disabled={busy !== null}>{busy === 'test' ? 'Testing…' : 'Test'}</button>
        <button className="btn btn-dark" onClick={save} disabled={busy !== null}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
        <span className="ml-2 text-[12px] text-ink-faint">Test sends one short request with these settings.</span>
      </div>
    </div>
  );
}

function OllamaSetup({ onReady }: { onReady: (model: string) => void }) {
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const [progress, setProgress] = useState<{ text: string; pct: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    getOllamaStatus().then(setStatus).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(refresh, [refresh]);

  // After the installer starts, check every few seconds until Ollama is up.
  const [installing, setInstalling] = useState(false);
  useEffect(() => {
    if (!installing) return;
    const started = Date.now();
    const timer = setInterval(() => {
      getOllamaStatus().then((s) => {
        setStatus(s);
        if (s.running || Date.now() - started > 5 * 60_000) setInstalling(false);
      }).catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [installing]);

  const install = async () => {
    setError(null);
    setProgress({ text: 'Downloading Ollama…', pct: null });
    try {
      await installOllama((p) => {
        if (p.status === 'installing') { setProgress(null); setInstalling(true); return; }
        const pct = p.total && p.completed ? Math.round((p.completed / p.total) * 100) : null;
        setProgress({ text: `Downloading Ollama ${formatBytes(p.completed)}${p.total ? ` / ${formatBytes(p.total)}` : ''}`, pct });
      });
    } catch (e) {
      setProgress(null);
      toast.error("Couldn't install Ollama", errorMessage(e));
    }
  };

  const download = async () => {
    if (!status) return;
    setError(null);
    setProgress({ text: 'Starting download…', pct: null });
    try {
      await pullOllamaModel(status.recommended_model, (p) => {
        const pct = p.total && p.completed ? Math.round((p.completed / p.total) * 100) : null;
        setProgress({ text: `${p.status ?? ''} ${p.total ? `${formatBytes(p.completed)} / ${formatBytes(p.total)}` : ''}`.trim(), pct });
      });
      setProgress(null);
      onReady(status.recommended_model);
      refresh();
    } catch (e) {
      setProgress(null);
      toast.error("Couldn't download the model", errorMessage(e));
    }
  };

  if (!status) return <div className="card mt-3 p-4 text-[12.5px] text-ink-muted">{error ?? 'Checking Ollama…'}</div>;

  return (
    <div className="card mt-3 flex flex-col gap-3 p-4 text-[12.5px]">
      <Step done={status.installed} label="Ollama installed">
        {!status.installed && !progress && !installing && (
          status.can_auto_install ? (
            <button className="btn btn-dark btn-sm" onClick={install}><Download size={12} /> Install Ollama (about 2 GB)</button>
          ) : (
            <span>
              <button className="btn btn-outline btn-sm" onClick={() => openExternal(status.download_url)}><ExternalLink size={12} /> Download Ollama</button>
              <span className="mx-1.5 text-ink-faint">then</span>
              <button className="btn btn-ghost btn-sm" onClick={refresh}><RefreshCw size={12} /> Check again</button>
            </span>
          )
        )}
        {installing && !status.installed && <span className="text-ink-muted">Finish the Ollama installer window; Lexis continues by itself.</span>}
      </Step>
      <Step done={status.running} label={`Ollama running${status.version ? ` (v${status.version})` : ''}`}>
        {status.installed && !status.running && (
          <span className="text-ink-muted">Open the Ollama app to start it, then <button className="btn btn-ghost btn-sm" onClick={refresh}><RefreshCw size={12} /> Check again</button></span>
        )}
      </Step>
      <Step done={status.has_recommended} label={`AI model ${status.recommended_model} (${MODEL_SIZES[status.recommended_model] ?? 'large download'})`}>
        {status.running && !status.has_recommended && !progress && (
          <button className="btn btn-dark btn-sm" onClick={download}><Download size={12} /> Download model</button>
        )}
      </Step>

      {progress && (
        <div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-accent transition-all" style={{ width: `${progress.pct ?? 0}%` }} />
          </div>
          <div className="mt-1 text-ink-muted">{progress.text}{progress.pct !== null ? ` · ${progress.pct}%` : ''}</div>
        </div>
      )}
      {status.ram_gb !== null && status.ram_gb < 8 && (
        <div className="text-ink-muted">This computer has {status.ram_gb} GB of memory, so Lexis uses the smaller model.</div>
      )}
      {status.models.length > 0 && <div className="text-ink-muted">Models on this computer: {status.models.join(', ')}</div>}
      {status.has_recommended && <Notice tone="ok">Ready. Click Test, then Save.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function CloudAccount({ account, onChange }: { account: AISettings['cloud_account']; onChange: (s: AISettings) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { onChange(await cloudLogin(email, password)); setPassword(''); setError(null); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };

  if (account) {
    return (
      <div className="card mt-3 flex items-center gap-2.5 p-4 text-[12.5px]">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-pos-bg text-pos"><Check size={12} /></span>
        <span className="text-ink-muted">Signed in as <span className="text-ink">{account.email}</span></span>
        <button className="btn btn-ghost btn-sm ml-auto" onClick={async () => onChange(await cloudLogout())}>Sign out</button>
      </div>
    );
  }
  return (
    <form className="card mt-3 flex flex-col gap-3 p-4 text-[12.5px]" onSubmit={signIn}>
      <div className="text-ink-muted">Sign in with your Lexis account to use Cloud AI (free daily requests).</div>
      <input className="field" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="field" type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <div className="flex items-center gap-2">
        <button className="btn btn-dark btn-sm" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <span className="ml-1 text-ink-muted">No account?</span>
        <button type="button" className="text-ink underline decoration-line-strong hover:decoration-ink" onClick={() => openExternal(`${LEXIS_WEB_URL}/app`)}>Create one on the website</button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

function Step({ done, label, children }: { done: boolean; label: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {done
        ? <span className="flex h-4 w-4 items-center justify-center rounded-full bg-pos-bg text-pos"><Check size={11} /></span>
        : <Circle size={16} strokeWidth={1.5} className="text-line-strong" />}
      <span className={done ? 'text-ink' : 'text-ink-muted'}>{label}</span>
      {children}
    </div>
  );
}
