import { useEffect, useState, type ReactNode } from 'react';
import { DESKTOP, getMe, getStatus, getToken, type AppMode } from '../../api/client';
import { useAppStore } from '../../stores/appStore';
import { LoginView } from './LoginView';
import { LogoMark } from '../brand/Logo';

type State = 'loading' | 'ready' | 'login' | 'offline';

/** Desktop: the local backend needs a few seconds to start; keep asking for up to a minute. */
async function waitForStatus() {
  const deadline = Date.now() + (DESKTOP ? 60_000 : 0);
  for (;;) {
    try { return await getStatus(); }
    catch (e) {
      if (Date.now() > deadline || (e as { response?: unknown })?.response) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

/** Desktop: render the app directly. Web: require a valid login first. */
export function AuthGate({ children }: { children: ReactNode }) {
  const setSession = useAppStore((s) => s.setSession);
  const [state, setState] = useState<State>('loading');
  const [mode, setMode] = useState<AppMode>('desktop');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { app_mode } = await waitForStatus();
        if (cancelled) return;
        setMode(app_mode);
        if (app_mode === 'desktop') { setSession('desktop', null); setState('ready'); return; }
        if (!getToken()) { setState('login'); return; }
        const user = await getMe();
        if (!cancelled) { setSession('web', user); setState('ready'); }
      } catch (e) {
        if (cancelled) return;
        // 401 → token expired (the client already cleared it); anything else → server unreachable
        setState((e as { response?: unknown })?.response ? 'login' : 'offline');
      }
    })();
    return () => { cancelled = true; };
  }, [setSession]);

  useEffect(() => {
    const onLogout = () => { setSession(mode, null); setState('login'); };
    window.addEventListener('lexis:logout', onLogout);
    return () => window.removeEventListener('lexis:logout', onLogout);
  }, [mode, setSession]);

  if (state === 'loading') return <BootSplash />;
  if (state === 'offline') return <BootSplash offline />;
  if (state === 'login') {
    return <LoginView onLoggedIn={(user) => {
      // Fresh account → fresh workspace state; reload is the simplest reliable reset.
      setSession('web', user);
      window.location.reload();
    }} />;
  }
  return <>{children}</>;
}

/**
 * Full-screen loader while the app connects. The mark sits exactly where the pre-JS
 * splash in index.html drew it, so the hand-over is seamless.
 */
function BootSplash({ offline = false }: { offline?: boolean }) {
  // The hosted server sleeps when idle; after a few seconds, say why it's slow.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, []);

  const status = offline
    ? "Can't reach the Lexis server."
    : DESKTOP
      ? (slow ? 'Starting the local engine. Almost there.' : 'Starting Lexis')
      : (slow ? 'Waking the server. The first load can take up to a minute.' : 'Loading your workspace');

  return (
    <div className="boot-splash" role="status" aria-live="polite" style={{ animationDelay: '0s' }}>
      <LogoMark size={44} animated={!offline} />
      <div className="absolute left-1/2 top-[calc(50%+30px)] flex -translate-x-1/2 flex-col items-center">
        <span className="boot-word">Lexis</span>
        {!offline && <span className="boot-track" />}
        <span className="boot-status text-center">{status}</span>
        {offline && (
          <button className="btn btn-outline mt-4" onClick={() => window.location.reload()}>Try again</button>
        )}
      </div>
    </div>
  );
}
