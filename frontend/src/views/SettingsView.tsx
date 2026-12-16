import { useState, type FormEvent, type ReactNode } from 'react';
import { SlidersHorizontal, Cpu, ShieldCheck, UserRound, Info, Sun, Moon, Monitor, Trash2, LogOut, Download } from 'lucide-react';
import { DOWNLOAD_PAGE } from '../lib/download';
import { useAppStore, type SettingsSection, type ThemePref } from '../stores/appStore';
import { AISettingsView } from './AISettingsView';
import { PrivacyFacts } from '../components/privacy/Privacy';
import { Notice, SectionTitle, SettingRow, Switch } from '../components/ui/controls';
import { toast } from '../stores/toastStore';
import { useStartTour } from '../components/onboarding/onboardingKeys';
import { DESKTOP, changePassword, clearHistory, deleteAccount, errorMessage, logout } from '../api/client';

const SECTIONS: { id: SettingsSection; label: string; icon: typeof Cpu; hint: string }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal, hint: 'Theme and editor' },
  { id: 'ai', label: 'AI', icon: Cpu, hint: 'Which AI answers' },
  { id: 'privacy', label: 'Privacy & data', icon: ShieldCheck, hint: 'What is stored and sent' },
  DESKTOP
    ? { id: 'account', label: 'About', icon: Info, hint: 'This app' }
    : { id: 'account', label: 'Account', icon: UserRound, hint: 'Password, sign out' },
];

const TITLES: Record<SettingsSection, [string, string]> = {
  general: ['General', 'How Lexis looks and behaves on this device.'],
  ai: ['AI', 'Choose how the AI features and the assistant get their answers.'],
  privacy: ['Privacy & data', 'Exactly what Lexis keeps and what leaves your database.'],
  account: DESKTOP ? ['About', 'Lexis desktop app.'] : ['Account', 'Your Lexis account.'],
};

export function SettingsView() {
  const { settingsSection, openSettings } = useAppStore();
  const [title, subtitle] = TITLES[settingsSection];

  return (
    <div className="flex h-full">
      <nav className="w-[200px] shrink-0 border-r border-line px-3 py-8" aria-label="Settings sections">
        <div className="mb-2 px-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint">Settings</div>
        <div className="flex flex-col gap-0.5">
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = settingsSection === id;
            return (
              <button
                key={id}
                onClick={() => openSettings(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[13.5px] transition-colors ${active ? 'bg-muted font-medium text-ink' : 'text-ink-muted hover:bg-hover hover:text-ink'}`}
              >
                <Icon size={16} strokeWidth={1.75} className={`shrink-0 ${active ? 'text-accent' : ''}`} />
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto">
        <div key={settingsSection} className="view-enter mx-auto max-w-[720px] px-8 py-8">
          <h1 className="font-display text-[22px] font-medium tracking-[-0.02em] text-ink">{title}</h1>
          <p className="mb-7 mt-1 text-[13px] text-ink-muted">{subtitle}</p>
          {settingsSection === 'general' && <General />}
          {settingsSection === 'ai' && <AISettingsView />}
          {settingsSection === 'privacy' && <PrivacySection />}
          {settingsSection === 'account' && (DESKTOP ? <About /> : <Account />)}
        </div>
      </div>
    </div>
  );
}

/* ─── General ─── */
const THEMES: { id: ThemePref; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

function General() {
  const { prefs, setPrefs } = useAppStore();
  const startTour = useStartTour();
  return (
    <>
      <SectionTitle title="Appearance" />
      <div className="card">
        <SettingRow title="Theme" description="System follows your computer's light or dark setting.">
          <div className="seg" role="radiogroup" aria-label="Theme">
            {THEMES.map(({ id, label, icon: Icon }) => (
              <button key={id} role="radio" aria-checked={prefs.theme === id} data-active={prefs.theme === id} onClick={() => setPrefs({ theme: id })}>
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>
        </SettingRow>
      </div>

      <SectionTitle title="Getting started" />
      <div className="card">
        <SettingRow title="Product tour" description="A one-minute walk through where everything is in Lexis.">
          <button className="btn btn-outline btn-sm" onClick={startTour}>Replay tour</button>
        </SettingRow>
      </div>

      <SectionTitle title="SQL console" />
      <div className="card">
        <SettingRow title="Editor text size" description="Size of the text in the query editor.">
          <select className="field h-8 w-[92px]" value={prefs.editorFontSize} onChange={(e) => setPrefs({ editorFontSize: Number(e.target.value) })} aria-label="Editor text size">
            {[12, 13, 14, 15, 16].map((n) => <option key={n} value={n}>{n} px</option>)}
          </select>
        </SettingRow>
        <SettingRow
          title="Run plain-English queries automatically"
          description="After the AI writes a query that only reads data, run it straight away. Queries that change data are never run automatically."
        >
          <Switch label="Run plain-English queries automatically" checked={prefs.autoRunNl} onChange={(v) => setPrefs({ autoRunNl: v })} />
        </SettingRow>
      </div>
    </>
  );
}

/* ─── Privacy & data ─── */
function PrivacySection() {
  const setHistory = useAppStore((s) => s.setHistory);
  const [confirm, setConfirm] = useState(false);

  const clear = async () => {
    try {
      const { deleted } = await clearHistory();
      setHistory([]);
      toast.success('History cleared', deleted ? `Deleted ${deleted} ${deleted === 1 ? 'entry' : 'entries'}.` : 'Your history was already empty.');
    } catch (e) { toast.error("Couldn't clear history", errorMessage(e)); }
    setConfirm(false);
  };

  return (
    <>
      <PrivacyFacts />

      <SectionTitle title="Your data" />
      <div className="card">
        <SettingRow
          title="Clear query history"
          description="Deletes the saved text of every query you ran on every database, favorites included. This can't be undone."
        >
          {confirm ? (
            <span className="flex items-center gap-1.5">
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>Cancel</button>
              <button className="btn btn-sm bg-neg text-white hover:opacity-90" onClick={clear}>Delete all</button>
            </span>
          ) : (
            <button className="btn btn-outline btn-sm" onClick={() => setConfirm(true)}><Trash2 size={12} /> Clear history</button>
          )}
        </SettingRow>
      </div>
    </>
  );
}

/* ─── Account (web) ─── */
function Account() {
  const user = useAppStore((s) => s.user);
  return (
    <>
      <div className="card">
        <SettingRow title="Email" description={user?.email ?? ''} />
        <SettingRow title="Desktop app" description="Adds local and private databases and fully offline AI. Windows and macOS.">
          <a className="btn btn-outline btn-sm" href={DOWNLOAD_PAGE} target="_blank" rel="noopener noreferrer"><Download size={12} /> Download</a>
        </SettingRow>
        <SettingRow title="Sign out" description="Sign out of Lexis on this browser.">
          <button className="btn btn-outline btn-sm" onClick={logout}><LogOut size={12} /> Sign out</button>
        </SettingRow>
      </div>

      <SectionTitle title="Change password" />
      <PasswordForm />

      <SectionTitle title="Delete account" description="Removes your account, saved connections, history and AI settings from Lexis. Your databases themselves are not touched." />
      <DeleteAccount />
    </>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent(''); setNext('');
      toast.success('Password changed');
    } catch (err) { toast.error("Couldn't change password", errorMessage(err)); }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="card flex flex-col gap-3 p-5">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Current password" id="pw-current">
          <input id="pw-current" className="field" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" id="pw-new">
          <input id="pw-new" className="field" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-dark" disabled={busy || !current || next.length < 8}>{busy ? 'Saving…' : 'Change password'}</button>
        <span className="text-[12px] text-ink-faint">At least 8 characters.</span>
      </div>
    </form>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await deleteAccount(password);
      localStorage.removeItem('dbpro-active-conn');
      logout();
    } catch (err) { setError(errorMessage(err)); setBusy(false); }
  };

  if (!open) {
    return (
      <div className="card border-neg/25 p-5">
        <button className="btn btn-outline btn-sm text-neg" onClick={() => setOpen(true)}><Trash2 size={12} /> Delete my account</button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="card flex flex-col gap-3 border-neg/30 p-5">
      <p className="text-[12.5px] text-ink-2">Enter your password to confirm. This deletes everything Lexis stores for you, permanently.</p>
      <input className="field max-w-[320px]" type="password" autoComplete="current-password" placeholder="Password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" autoFocus />
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setPassword(''); setError(''); }}>Cancel</button>
        <button className="btn bg-neg text-white hover:opacity-90" disabled={busy || !password}>{busy ? 'Deleting…' : 'Delete account permanently'}</button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

/* ─── About (desktop) ─── */
function About() {
  return (
    <div className="card">
      <SettingRow title="Lexis desktop" description="Works with local, private and cloud databases. No account needed." />
      <SettingRow title="Where your data lives" description="Saved connections, history and settings are stored on this computer only. Passwords and API keys are encrypted with a key kept in your system keychain." />
      <SettingRow title="Lexis Cloud AI account" description="Optional. Sign in under AI to use Cloud AI; everything else works without an account." />
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <div><label className="label" htmlFor={id}>{label}</label>{children}</div>;
}
