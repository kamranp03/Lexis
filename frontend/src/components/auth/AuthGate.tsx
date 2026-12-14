import { useEffect, useState, type ReactNode } from 'react';
import { DESKTOP, getMe, getStatus, getToken, type AppMode } from '../../api/client';
import { useAppStore } from '../../stores/appStore';
import { LoginView } from './LoginView';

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

  if (state === 'loading') return <Centered>{DESKTOP ? 'Starting Lexis…' : 'Loading…'}</Centered>;
  if (state === 'offline') return <Centered>Can't reach the Lexis server. Check your connection and refresh.</Centered>;
  if (state === 'login') {
    return <LoginView onLoggedIn={(user) => {
      // Fresh account → fresh workspace state; reload is the simplest reliable reset.
      setSession('web', user);
      window.location.reload();
    }} />;
  }
  return <>{children}</>;
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="flex h-screen items-center justify-center bg-app text-[13px] text-ink-muted">{children}</div>;
}
