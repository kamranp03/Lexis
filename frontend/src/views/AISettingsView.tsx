import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  getAISettings, updateAISettings, testAISettings, deleteAIKey, getOllamaStatus, pullOllamaModel, errorMessage,
  type AISettings, type AIMode, type AIProvider, type OwnKeyProvider, type AITestResult, type OllamaStatus,
} from '../api/client';

// Functional first; visual polish is Phase 5.

const OWN_KEY_PROVIDERS: OwnKeyProvider[] = ['openai', 'claude', 'groq'];

const MODES: { id: AIMode; title: string; desc: string }[] = [
  { id: 'cloud', title: 'Lexis Cloud AI', desc: 'Fast and smart. Nothing to set up.' },
  { id: 'local', title: 'Private Local AI', desc: 'Runs on your computer with Ollama. Works offline; nothing leaves your machine.' },
  { id: 'own_key', title: 'My own API key', desc: 'Use your OpenAI, Claude or Groq key. No Lexis limits.' },
];

const providerFor = (mode: AIMode, own: OwnKeyProvider): AIProvider | null =>
  mode === 'local' ? 'ollama' : mode === 'own_key' ? own : null;

const formatBytes = (n?: number) => (n ? `${(n / 1e9).toFixed(2)} GB` : '');

export function AISettingsView() {
  const [settings, setSettings] = useState<AISettings | null>(null);
  const [mode, setMode] = useState<AIMode>('cloud');
  const [ownProvider, setOwnProvider] = useState<OwnKeyProvider>('openai');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);
  const [test, setTest] = useState<AITestResult | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback((s: AISettings) => {
    setSettings(s);
    setMode(s.mode);
    setOwnProvider(s.own_key_provider);
    const p = providerFor(s.mode, s.own_key_provider);
    setModel(p ? s.models[p] : '');
    setApiKey('');
  }, []);

  useEffect(() => {
    getAISettings().then(load).catch((e) => setNotice({ ok: false, text: errorMessage(e) }));
  }, [load]);

  if (!settings) {
    return <div className="flex h-full items-center justify-center text-[13px] text-ink-muted">{notice?.text ?? 'Loading…'}</div>;
  }

  const provider = providerFor(mode, ownProvider);
  const meta = provider ? settings.providers[provider] : null;
  const savedKey = mode === 'own_key' ? settings.saved_keys[ownProvider] : null;
  const payload = { mode, own_key_provider: ownProvider, model: model.trim(), api_key: apiKey.trim() };

  const pickMode = (m: AIMode) => {
    setMode(m); setTest(null); setNotice(null);
    const p = providerFor(m, ownProvider);
    setModel(p ? settings.models[p] : '');
  };
  const pickProvider = (p: OwnKeyProvider) => {
    setOwnProvider(p); setTest(null); setNotice(null); setApiKey('');
    setModel(settings.models[p]);
  };

  const runTest = async () => {
    setBusy('test'); setTest(null);
    try { setTest(await testAISettings(payload)); }
    catch (e) { setTest({ ok: false, message: errorMessage(e) }); }
    setBusy(null);
  };

  const save = async () => {
    setBusy('save'); setNotice(null);
    try { load(await updateAISettings(payload)); setNotice({ ok: true, text: 'Saved. All AI features now use this option.' }); }
    catch (e) { setNotice({ ok: false, text: errorMessage(e) }); }
    setBusy(null);
  };

  const removeKey = async () => {
    try { load(await deleteAIKey(ownProvider)); setNotice({ ok: true, text: 'Key removed.' }); }
    catch (e) { setNotice({ ok: false, text: errorMessage(e) }); }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[720px] px-8 py-8">
        <h1 className="font-display text-[22px] font-medium tracking-[-0.02em] text-ink">AI settings</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Choose how Lexis's AI works. Active now: <span className="text-ink-2">{MODES.find((m) => m.id === settings.mode)?.title}</span></p>

        {/* 1. Mode */}
        <div className="mt-6 flex flex-col gap-2">
          {MODES.map((m) => {
            const disabled = m.id === 'local' && !settings.options.local_allowed;
            return (
              <label key={m.id} className={`card flex cursor-pointer items-start gap-3 p-4 ${mode === m.id ? 'ring-2 ring-accent' : ''} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
                <input type="radio" name="ai-mode" className="mt-1" checked={mode === m.id} disabled={disabled} onChange={() => pickMode(m.id)} />
                <div>
                  <div className="text-[13.5px] font-medium text-ink">{m.title}</div>
                  <div className="text-[12.5px] text-ink-muted">
                    {disabled ? 'Available in the desktop app.' : m.desc}
                    {m.id === 'cloud' && !settings.options.cloud_available && ' (Not available on this server.)'}
                    {m.id === 'cloud' && settings.options.cloud_available && settings.cloud_usage.limit > 0 &&
                      ` Used today: ${settings.cloud_usage.used} of ${settings.cloud_usage.limit}.`}
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        {/* 2. Details for the chosen mode */}
        {mode === 'local' && <OllamaSetup onReady={(m) => setModel(m)} />}

        {mode === 'own_key' && (
          <div className="card mt-4 flex flex-col gap-4 p-4">
            <div>
              <label className="label">Provider</label>
              <select className="field" value={ownProvider} onChange={(e) => pickProvider(e.target.value as OwnKeyProvider)}>
                {OWN_KEY_PROVIDERS.map((p) => <option key={p} value={p}>{settings.providers[p].label}</option>)}
              </select>
            </div>
            <div>
              <label className="label">API key</label>
              <input
                className="field" type="password" autoComplete="off" value={apiKey}
                onChange={(e) => { setApiKey(e.target.value); setTest(null); }}
                placeholder={savedKey ? `Saved key ${savedKey} — leave empty to keep it` : meta?.key_hint}
              />
              {savedKey && <button className="btn btn-ghost btn-sm mt-1" onClick={removeKey}>Remove saved key</button>}
            </div>
          </div>
        )}

        {meta && (
          <div className="card mt-4 p-4">
            <label className="label">Model</label>
            <input className="field" list="ai-model-options" value={model} onChange={(e) => { setModel(e.target.value); setTest(null); }} placeholder={`Default: ${meta.default_model}`} />
            <datalist id="ai-model-options">{meta.models.map((m) => <option key={m} value={m} />)}</datalist>
          </div>
        )}

        {/* 3. Test + save */}
        <div className="mt-5 flex items-center gap-2">
          <button className="btn btn-outline" onClick={runTest} disabled={busy !== null}>{busy === 'test' ? 'Testing…' : 'Test'}</button>
          <button className="btn btn-primary" onClick={save} disabled={busy !== null}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
        </div>
        {test && (
          <p className={`mt-3 text-[12.5px] ${test.ok ? 'text-green-600' : 'text-red-600'}`}>
            {test.ok ? '✓ ' : '✗ '}{test.message}{test.latency_ms ? ` (${(test.latency_ms / 1000).toFixed(1)}s)` : ''}
          </p>
        )}
        {notice && <p className={`mt-2 text-[12.5px] ${notice.ok ? 'text-green-600' : 'text-red-600'}`}>{notice.text}</p>}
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
      setError(errorMessage(e));
    }
  };

  if (!status) return <div className="card mt-4 p-4 text-[12.5px] text-ink-muted">{error ?? 'Checking Ollama…'}</div>;

  return (
    <div className="card mt-4 flex flex-col gap-3 p-4 text-[12.5px]">
      <Step done={status.installed} label="Ollama installed">
        {!status.installed && (
          <span>
            <a className="text-accent underline" href={status.download_url} target="_blank" rel="noreferrer">Download Ollama</a>, install it, then
            <button className="btn btn-ghost btn-sm ml-1" onClick={refresh}>Check again</button>
          </span>
        )}
      </Step>
      <Step done={status.running} label={`Ollama running${status.version ? ` (v${status.version})` : ''}`}>
        {status.installed && !status.running && (
          <span>Open the Ollama app to start it, then <button className="btn btn-ghost btn-sm" onClick={refresh}>Check again</button></span>
        )}
      </Step>
      <Step done={status.has_recommended} label={`AI model ${status.recommended_model} (about 4.7 GB)`}>
        {status.running && !status.has_recommended && !progress && (
          <button className="btn btn-primary btn-sm" onClick={download}>Download model</button>
        )}
      </Step>

      {progress && (
        <div>
          <div className="h-2 w-full overflow-hidden rounded bg-subtle">
            <div className="h-full bg-accent transition-all" style={{ width: `${progress.pct ?? 0}%` }} />
          </div>
          <div className="mt-1 text-ink-muted">{progress.text}{progress.pct !== null ? ` · ${progress.pct}%` : ''}</div>
        </div>
      )}
      {status.models.length > 0 && <div className="text-ink-muted">Models on this computer: {status.models.join(', ')}</div>}
      {status.has_recommended && <div className="text-green-600">✓ Ready. Click Test, then Save.</div>}
      {error && <div className="text-red-600">{error}</div>}
    </div>
  );
}

function Step({ done, label, children }: { done: boolean; label: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={done ? 'text-green-600' : 'text-ink-faint'}>{done ? '✓' : '○'}</span>
      <span className={done ? 'text-ink' : 'text-ink-muted'}>{label}</span>
      {children}
    </div>
  );
}
