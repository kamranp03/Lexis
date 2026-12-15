import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, ShieldCheck, ArrowLeft } from 'lucide-react';
import { errorMessage, login, register, setToken, type AuthUser } from '../../api/client';
import { LogoMark } from '../brand/Logo';
import { Notice } from '../ui/controls';

export function LoginView({ onLoggedIn }: { onLoggedIn: (user: AuthUser) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isLogin = mode === 'login';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const session = isLogin ? await login(email, password) : await register(email, password);
      setToken(session.token);
      setPassword('');
      onLoggedIn(session.user);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-app">
      <div className="flex h-14 items-center px-6">
        <a href="/" className="flex items-center gap-1.5 text-[12.5px] text-ink-muted hover:text-ink"><ArrowLeft size={13} /> Lexis website</a>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-[380px]">
          <div className="mb-7 flex flex-col items-center text-center">
            <LogoMark size={40} />
            <h1 className="mt-5 font-display text-[22px] font-medium tracking-[-0.02em] text-ink">
              {isLogin ? 'Welcome back' : 'Create your Lexis account'}
            </h1>
            <p className="mt-1.5 text-[13px] text-ink-muted">
              {isLogin ? 'Log in to your workspace.' : 'Free. Connect cloud databases in a minute.'}
            </p>
          </div>

          <form onSubmit={submit} className="card p-6">
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="field h-10" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />

            <label className="label mt-4" htmlFor="password">Password</label>
            <div className="relative">
              <input
                id="password" className="field h-10 pr-10" type={show ? 'text' : 'password'} required
                minLength={isLogin ? undefined : 8} maxLength={72}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={password} onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button" onClick={() => setShow(!show)}
                className="icon-btn absolute right-1.5 top-1/2 -translate-y-1/2"
                aria-label={show ? 'Hide password' : 'Show password'}
              >
                {show ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            {!isLogin && <p className="mt-1.5 text-[11.5px] text-ink-faint">At least 8 characters.</p>}

            {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}

            <button className="btn btn-dark btn-lg mt-5 w-full" disabled={busy}>
              {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
            </button>
          </form>

          <p className="mt-5 text-center text-[12.5px] text-ink-muted">
            {isLogin ? 'New to Lexis?' : 'Already have an account?'}{' '}
            <button
              type="button" className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
              onClick={() => { setMode(isLogin ? 'register' : 'login'); setError(''); }}
            >
              {isLogin ? 'Create an account' : 'Log in'}
            </button>
          </p>

          <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-ink-faint">
            <ShieldCheck size={12} className="text-pos" /> Lexis never stores your table data. Passwords are encrypted.
          </p>
          <p className="mt-1 text-center text-[11.5px] text-ink-faint">The web version works with cloud databases. For local ones, use the desktop app.</p>
        </div>
      </div>
    </div>
  );
}
