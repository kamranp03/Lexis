import { useState, type FormEvent } from 'react';
import { errorMessage, login, register, setToken, type AuthUser } from '../../api/client';
import { LogoMark } from '../brand/Logo';

// Functional first; visual polish is Phase 5.
export function LoginView({ onLoggedIn }: { onLoggedIn: (user: AuthUser) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const session = mode === 'login' ? await login(email, password) : await register(email, password);
      setToken(session.token);
      onLoggedIn(session.user);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex h-screen items-center justify-center bg-app px-4">
      <form onSubmit={submit} className="card w-full max-w-[380px] p-6">
        <div className="mb-5 flex items-center gap-2">
          <LogoMark size={28} />
          <span className="font-display text-[18px] font-medium text-ink">Lexis</span>
        </div>
        <h1 className="text-[16px] font-medium text-ink">{mode === 'login' ? 'Log in' : 'Create your account'}</h1>
        <p className="mt-1 text-[12.5px] text-ink-muted">Works with cloud databases. For local databases, use the desktop app.</p>

        <label className="label mt-5" htmlFor="email">Email</label>
        <input id="email" className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />

        <label className="label mt-3" htmlFor="password">Password</label>
        <input
          id="password" className="field" type="password" required minLength={mode === 'register' ? 8 : undefined}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
        {mode === 'register' && <p className="mt-1 text-[11.5px] text-ink-faint">At least 8 characters.</p>}

        {error && <p className="mt-3 text-[12.5px] text-red-600">{error}</p>}

        <button className="btn btn-primary btn-lg mt-5 w-full justify-center" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <button
          type="button" className="btn btn-ghost btn-sm mt-3 w-full justify-center"
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
        >
          {mode === 'login' ? "No account? Create one" : 'Already have an account? Log in'}
        </button>
      </form>
    </div>
  );
}
