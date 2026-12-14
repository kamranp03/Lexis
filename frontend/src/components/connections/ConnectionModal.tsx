import { useState, useEffect } from 'react';
import { X, Loader2, Lock } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { createConnection, updateConnection, getConnections, getDrivers, type Drivers } from '../../api/client';
import { ENGINES, type EngineId } from '../../lib/engines';
import { EngineTile } from '../../components/brand/EngineTile';

type Tab = 'form' | 'uri';

export function ConnectionModal() {
  const appMode = useAppStore((s) => s.appMode);
  const { showConnectionModal, setShowConnectionModal, setConnections, editingConnection, setEditingConnection, setActiveConnection, connections } = useAppStore();
  const isEdit = !!editingConnection;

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

  /* eslint-disable react-hooks/set-state-in-effect -- form is seeded from the connection being edited */
  useEffect(() => {
    if (!editingConnection) return;
    setName(editingConnection.name);
    setDbType(editingConnection.db_type);
    const cfg = editingConnection.config;
    if (cfg.uri) { setUri(cfg.uri); setTab('uri'); }
    else {
      setHost(cfg.host || 'localhost'); setPort(String(cfg.port || ENGINES[editingConnection.db_type]?.port || ''));
      setUsername(cfg.username || ''); setPassword(''); setDatabase(cfg.database || ''); setTab('form');
    }
  }, [editingConnection]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => { if (showConnectionModal) getDrivers().then(setDrivers).catch(() => {}); }, [showConnectionModal]);

  const resetForm = () => {
    setName(''); setDbType('postgresql'); setHost('localhost'); setPort('5432');
    setUsername(''); setPassword(''); setDatabase(''); setUri(''); setError(''); setTab('form');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const config = tab === 'uri' ? { uri } : { host, port: parseInt(port), username, password, database };
      let saved;
      if (isEdit && editingConnection) saved = await updateConnection(editingConnection.id, { name, db_type: dbType, config });
      else saved = await createConnection({ name, db_type: dbType, config });
      const updated = await getConnections();
      setConnections(updated);
      if (!isEdit && connections.length === 0 && saved) setActiveConnection(saved);
      close();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
        || (err instanceof Error ? err.message : 'Failed to save connection');
      setError(msg);
    }
    setLoading(false);
  };

  const uriHint: Record<EngineId, string> = {
    postgresql: 'postgresql://user:password@host:5432/database',
    mysql: 'mysql://user:password@host:3306/database',
    mongodb: 'mongodb+srv://user:password@cluster.example.net/database',
    oracle: 'oracle://user:password@host:1521/service',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="w-full max-w-[520px] overflow-hidden rounded-[14px] border border-line bg-surface shadow-e3" role="dialog" aria-modal="true" aria-labelledby="conn-title">
        <div className="flex items-start justify-between px-6 pb-4 pt-5">
          <div>
            <h2 id="conn-title" className="font-display text-[17px] font-medium tracking-[-0.01em] text-ink">{isEdit ? 'Edit connection' : 'Add a database'}</h2>
            <p className="mt-0.5 text-[12.5px] text-ink-muted">{isEdit ? 'Update how Lexis reaches this database.' : 'Choose an engine, then enter connection details.'}</p>
          </div>
          <button onClick={close} className="icon-btn" aria-label="Close"><X size={15} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-6 pb-5">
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
                      title={unavailable ? 'Driver not installed on the server' : ENGINES[id].label}
                      className={`flex flex-col items-center gap-1.5 rounded-[10px] border px-2 py-3 text-[12px] transition-colors ${on ? 'border-accent bg-accent-soft text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:bg-subtle'} ${unavailable ? 'opacity-50' : ''}`}
                    >
                      <EngineTile id={id} size={30} />
                      {ENGINES[id].label}
                    </button>
                  );
                })}
              </div>
              {drivers && !drivers[dbType] && <p className="mt-2 text-[12px] text-warn">The {ENGINES[dbType].label} driver isn’t installed on the server, so this connection may fail.</p>}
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

            {appMode === 'web' && (
              <p className="text-[12px] text-ink-muted">The web version connects to databases on the internet (Neon, Supabase, MongoDB Atlas, AWS RDS…). For local databases, use the desktop app.</p>
            )}
            {error && <p className="rounded-[8px] border border-neg/20 bg-neg-bg px-3 py-2 text-[12.5px] text-neg">{error}</p>}
          </div>

          <div className="flex items-center gap-2 border-t border-line bg-subtle px-6 py-3.5">
            <span className="flex items-center gap-1.5 text-[11.5px] text-ink-faint"><Lock size={11} /> Stored on your Lexis server</span>
            <button type="button" className="btn btn-ghost ml-auto" onClick={close}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading || !name}>
              {loading && <Loader2 size={13} className="animate-spin" />}
              {isEdit ? 'Save changes' : 'Add database'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
