import { useState, useEffect } from 'react';
import { X, Loader2, Lock } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { Notice } from '../ui/controls';
import { createConnection, updateConnection, getConnections, getDrivers, errorMessage, type Drivers, type ConnectionConfig } from '../../api/client';
import { ENGINES, type EngineId } from '../../lib/engines';
import { EngineTile } from '../../components/brand/EngineTile';
import { ProviderTile } from '../../components/brand/ProviderLogo';
import { CLOUD_PROVIDERS, detectEngine, guessProvider, checkConnectionString, defaultName, type CloudProviderId } from './cloudProviders';

type Tab = 'form' | 'uri';

/**
 * Add / edit a connection.
 * - Web: cloud databases only → pick a provider, paste one connection string; the engine is detected from it.
 * - Desktop: any database → host details or a connection URI.
 */
export function ConnectionModal() {
  const appMode = useAppStore((s) => s.appMode);
  const { showConnectionModal, setShowConnectionModal, setConnections, editingConnection, setEditingConnection, setActiveConnection, connections } = useAppStore();
  const isEdit = !!editingConnection;
  const isWeb = appMode === 'web';

  const [tab, setTab] = useState<Tab>('form');
  const [drivers, setDrivers] = useState<Drivers | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [dbType, setDbType] = useState<EngineId>('postgresql');
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState('5432');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState('');
  const [uri, setUri] = useState('');
  const [provider, setProvider] = useState<CloudProviderId>('supabase');

  /* eslint-disable react-hooks/set-state-in-effect -- form is seeded from the connection being edited */
  useEffect(() => {
    if (!editingConnection) return;
    setName(editingConnection.name);
    setDbType(editingConnection.db_type);
    const cfg = editingConnection.config;
    if (cfg.uri) { setUri(cfg.uri); setTab('uri'); setProvider(guessProvider(cfg.uri)); }
    else {
      setHost(cfg.host || 'localhost'); setPort(String(cfg.port || ENGINES[editingConnection.db_type]?.port || ''));
      setUsername(cfg.username || ''); setPassword(''); setDatabase(cfg.database || ''); setTab('form');
    }
  }, [editingConnection]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => { if (showConnectionModal && !isWeb) getDrivers().then(setDrivers).catch(() => {}); }, [showConnectionModal, isWeb]);

  const resetForm = () => {
    setName(''); setDbType('postgresql'); setHost('localhost'); setPort('5432');
    setUsername(''); setPassword(''); setDatabase(''); setUri(''); setError(''); setTab('form');
    setProvider('supabase');
    setEditingConnection(null);
  };

  const close = () => { setShowConnectionModal(false); resetForm(); };

  useEffect(() => {
    if (!showConnectionModal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!showConnectionModal) return null;

  const pickEngine = (id: EngineId) => {
    setDbType(id);
    if (!isEdit) setPort(ENGINES[id].port);
  };

  const detected = isWeb ? detectEngine(uri) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    let type: EngineId = dbType;
    let config: ConnectionConfig;
    let connName = name.trim();
    if (isWeb) {
      const problem = checkConnectionString(uri);
      if (problem) { setError(problem); return; }
      type = detected!;
      config = { uri: uri.trim() };
      connName = connName || defaultName(provider, uri);
    } else {
      config = tab === 'uri' ? { uri } : { host, port: parseInt(port), username, password, database };
    }

    setLoading(true);
    try {
      let saved;
      if (isEdit && editingConnection) saved = await updateConnection(editingConnection.id, { name: connName, db_type: type, config });
      else saved = await createConnection({ name: connName, db_type: type, config });
      setConnections(await getConnections());
      if (!isEdit && connections.length === 0 && saved) setActiveConnection(saved);
      close();
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
    setLoading(false);
  };

  const uriHint: Record<EngineId, string> = {
    postgresql: 'postgresql://user:password@host:5432/database',
    mysql: 'mysql://user:password@host:3306/database',
    mongodb: 'mongodb+srv://user:password@cluster.example.net/database',
    oracle: 'oracle://user:password@host:1521/service',
  };

  const current = CLOUD_PROVIDERS.find((p) => p.id === provider)!;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      {/* max-h + inner scroll: header and buttons always stay on screen */}
      <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-[520px] flex-col overflow-hidden rounded-[14px] border border-line bg-surface shadow-e3" role="dialog" aria-modal="true" aria-labelledby="conn-title">
        <div className="flex shrink-0 items-start justify-between px-6 pb-4 pt-5">
          <div>
            <h2 id="conn-title" className="font-display text-[17px] font-medium tracking-[-0.01em] text-ink">{isEdit ? 'Edit connection' : isWeb ? 'Connect a cloud database' : 'Add a database'}</h2>
            <p className="mt-0.5 text-[12.5px] text-ink-muted">
              {isEdit ? 'Update how Lexis reaches this database.'
                : isWeb ? 'Pick where your database is hosted, then paste its connection string.'
                : 'Choose an engine, then enter connection details.'}
            </p>
          </div>
          <button onClick={close} className="icon-btn" aria-label="Close"><X size={15} /></button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-5">
            {isWeb ? (
              <>
                <div>
                  <span className="label">Hosted on</span>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {CLOUD_PROVIDERS.map((p) => (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => { setProvider(p.id); setError(''); }}
                        className={`flex flex-col items-center gap-1.5 rounded-[10px] border px-2 py-3 text-[12px] transition-colors ${provider === p.id ? 'border-accent bg-accent-soft text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:bg-subtle'}`}
                      >
                        <ProviderTile id={p.id} size={30} />
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-[10px] border border-line bg-subtle px-3.5 py-3 text-[12.5px] text-ink-2">
                  <div className="font-medium text-ink">Where to find it</div>
                  <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-ink-muted">
                    {current.steps.map((s) => <li key={s}>{s}</li>)}
                  </ol>
                </div>

                <div>
                  <label className="label" htmlFor="conn-uri">Connection string</label>
                  <textarea
                    id="conn-uri" rows={3} spellCheck={false} autoFocus
                    className="field h-auto resize-none py-2 font-mono text-[12px] leading-[1.5]"
                    value={uri} onChange={(e) => {
                      setUri(e.target.value); setError('');
                      const known = guessProvider(e.target.value);  // pasted a Neon string under Supabase? switch
                      if (known !== 'other') setProvider(known);
                    }}
                    placeholder={current.example} required
                  />
                  <div className="mt-1.5 min-h-[18px] text-[12px]">
                    {uri.trim() && (detected
                      ? <span className="inline-flex items-center gap-1.5 text-ink-muted"><EngineTile id={detected} size={16} /> Detected: <b className="text-ink">{ENGINES[detected].label}</b></span>
                      : <span className="text-warn">Paste a string starting with postgresql://, mysql:// or mongodb+srv://</span>)}
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="conn-name">Name <span className="font-normal text-ink-faint">(optional)</span></label>
                  <input id="conn-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={uri.trim() ? defaultName(provider, uri) : 'e.g. Production orders'} />
                </div>

                <p className="text-[12px] text-ink-muted">Local databases (localhost, your network) need the Lexis desktop app.</p>
              </>
            ) : (
              <>
                <div>
                  <span className="label">Engine</span>
                  <div className="grid grid-cols-4 gap-2">
                    {(Object.keys(ENGINES) as EngineId[]).map((id) => {
                      const unavailable = drivers ? !drivers[id] : false;
                      const on = dbType === id;
                      return (
                        <button
                          type="button"
                          key={id}
                          onClick={() => pickEngine(id)}
                          title={unavailable ? 'Driver not installed' : ENGINES[id].label}
                          className={`flex flex-col items-center gap-1.5 rounded-[10px] border px-2 py-3 text-[12px] transition-colors ${on ? 'border-accent bg-accent-soft text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:bg-subtle'} ${unavailable ? 'opacity-50' : ''}`}
                        >
                          <EngineTile id={id} size={30} />
                          {ENGINES[id].label}
                        </button>
                      );
                    })}
                  </div>
                  {drivers && !drivers[dbType] && <p className="mt-2 text-[12px] text-warn">The {ENGINES[dbType].label} driver isn’t installed, so this connection may fail.</p>}
                </div>

                <div>
                  <label className="label" htmlFor="conn-name">Name</label>
                  <input id="conn-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Production orders" required autoFocus />
                </div>

                <div className="seg w-full">
                  <button type="button" className="flex-1 justify-center" data-active={tab === 'form'} onClick={() => setTab('form')}>Host details</button>
                  <button type="button" className="flex-1 justify-center" data-active={tab === 'uri'} onClick={() => setTab('uri')}>Connection URI</button>
                </div>

                {tab === 'form' ? (
                  <div className="grid grid-cols-6 gap-3">
                    <div className="col-span-4"><label className="label">Host</label><input className="field" value={host} onChange={(e) => setHost(e.target.value)} /></div>
                    <div className="col-span-2"><label className="label">Port</label><input className="field tnum" value={port} onChange={(e) => setPort(e.target.value)} /></div>
                    <div className="col-span-3"><label className="label">Username</label><input className="field" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" /></div>
                    <div className="col-span-3"><label className="label">Password</label><input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder={isEdit && editingConnection?.has_password ? 'Saved — leave empty to keep' : ''} /></div>
                    <div className="col-span-6"><label className="label">Database</label><input className="field" value={database} onChange={(e) => setDatabase(e.target.value)} placeholder={dbType === 'oracle' ? 'Service name' : 'Database name'} /></div>
                  </div>
                ) : (
                  <div>
                    <label className="label">Connection URI</label>
                    <input className="field font-mono text-[12px]" value={uri} onChange={(e) => setUri(e.target.value)} placeholder={uriHint[dbType]} />
                  </div>
                )}
              </>
            )}

          </div>

          {/* Outside the scroll area, so it's always visible */}
          {error && <div className="mx-6 mb-3 shrink-0"><Notice tone="error">{error}</Notice></div>}

          <div className="flex shrink-0 items-center gap-2 border-t border-line bg-subtle px-6 py-3.5">
            <button type="button" onClick={() => useAppStore.getState().setPrivacyOpen(true)} className="flex items-center gap-1.5 text-[11.5px] text-ink-faint hover:text-ink-muted" title="How Lexis handles your data">
              <Lock size={11} /> {isWeb ? 'Password encrypted. Your rows are never stored.' : 'Stored on this computer, encrypted'}
            </button>
            <button type="button" className="btn btn-ghost ml-auto" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading || (isWeb ? !uri.trim() : !name)}>
              {loading && <Loader2 size={13} className="animate-spin" />}
              {isEdit ? 'Save changes' : isWeb ? 'Connect' : 'Add database'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
