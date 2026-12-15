import type { ReactNode } from 'react';
import { ShieldCheck, DatabaseZap, KeyRound, History, Wrench, BookOpen, MessageCircle, Cpu, ArrowRight } from 'lucide-react';
import { DESKTOP } from '../../api/client';
import { useAppStore } from '../../stores/appStore';
import { CloseButton, Modal, Switch } from '../ui/controls';
import { PRIVACY_SEEN_KEY } from '../onboarding/onboardingKeys';

/*
 * What Lexis stores and what the AI sees. Every sentence here must stay true to the code:
 * - rows: never persisted (routers/query.py saves query text + counts only)
 * - connection configs and API keys: Fernet-encrypted (services/crypto.py)
 * - AI: schema text + request (ai/tools.py); Explain adds the first 20 rows (ai/nodes.py)
 * - assistant: chat only (routers/assistant.py)
 */

export function PrivacyDialog() {
  const { privacyOpen, setPrivacyOpen, openSettings } = useAppStore();
  const close = () => { localStorage.setItem(PRIVACY_SEEN_KEY, '1'); setPrivacyOpen(false); };

  return (
    <Modal open={privacyOpen} onClose={close} labelledBy="privacy-title" width={600}>
      <div className="flex items-start gap-3.5 border-b border-line px-6 pb-5 pt-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-pos-bg text-pos">
          <ShieldCheck size={20} strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="privacy-title" className="font-display text-[17px] font-medium tracking-[-0.01em] text-ink">Your data stays in your database</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
            Lexis reads your database live and never keeps a copy of your rows. Here is exactly what is saved and what the AI can see.
          </p>
        </div>
        <CloseButton onClick={close} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <PrivacyFacts />
      </div>

      <div className="flex items-center gap-2 border-t border-line bg-subtle px-6 py-3.5">
        <button className="btn btn-ghost" onClick={() => { close(); openSettings('privacy'); }}>
          Privacy settings <ArrowRight size={13} />
        </button>
        <button className="btn btn-dark ml-auto" onClick={close}>Got it</button>
      </div>
    </Modal>
  );
}

/** The facts, shared by the dialog and Settings > Privacy & data. */
export function PrivacyFacts({ showAIControl = true }: { showAIControl?: boolean }) {
  const { prefs, setPrefs } = useAppStore();
  const where = DESKTOP ? 'on this computer' : 'in your Lexis account';

  return (
    <div className="flex flex-col gap-6">
      <Group title="What Lexis saves">
        <Fact icon={<DatabaseZap size={15} />} tone="pos" title="Your table data: never">
          Rows are read live from your database, shown to you and then discarded. Lexis does not copy, index or keep them.
        </Fact>
        <Fact icon={<KeyRound size={15} />} title="Connection details and API keys: encrypted">
          Saved {where} and encrypted before they are written. Passwords and keys are never sent back to the screen.
          {DESKTOP && ' The encryption key is kept in your system keychain.'}
        </Fact>
        <Fact icon={<History size={15} />} title="Query history: yours to clear">
          The text of the queries you run, so you can find and reuse them. No results are stored. Clear it any time in Settings.
        </Fact>
      </Group>

      <Group title="What the AI sees">
        <Fact icon={<Wrench size={15} />} title="Write, Fix and Optimize">
          Your table and column names and types, plus your request. No rows.
        </Fact>
        <Fact
          icon={<BookOpen size={15} />}
          title="Explain"
          action={showAIControl ? <Switch label="Allow Explain to send result rows" checked={prefs.shareRowsWithAI} onChange={(v) => setPrefs({ shareRowsWithAI: v })} /> : undefined}
        >
          {prefs.shareRowsWithAI
            ? 'Sends the first 20 rows of the result you are looking at, only when you click Explain.'
            : 'Turned off. Explain is disabled, so no rows ever go to the AI.'}
        </Fact>
        <Fact icon={<MessageCircle size={15} />} title="Assistant">
          Only your chat messages. It cannot see your databases.
        </Fact>
        <Fact icon={<Cpu size={15} />} tone="pos" title={DESKTOP ? 'Private Local AI: nothing leaves your computer' : 'Want AI fully offline?'}>
          {DESKTOP
            ? 'With Private Local AI selected, every AI request runs on this computer with Ollama.'
            : 'The desktop app can run the AI on your own computer with Ollama, so no request leaves it.'}
        </Fact>
      </Group>

      <p className="rounded-[8px] border border-line bg-subtle px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted">
        {DESKTOP
          ? 'The desktop app connects to your databases directly from this computer. Lexis Cloud AI requests go to Lexis, and your own API key goes straight to your provider. Lexis never uses your data to train models.'
          : 'In the web version, queries run from the Lexis server, so results pass through it on the way to your browser; they are not saved there. Lexis never uses your data to train models. For databases that must never leave your network, use the desktop app.'}
      </p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint">{title}</h3>
      <div className="overflow-hidden rounded-[10px] border border-line">{children}</div>
    </section>
  );
}

function Fact({ icon, title, tone, action, children }: { icon: ReactNode; title: string; tone?: 'pos'; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] ${tone === 'pos' ? 'bg-pos-bg text-pos' : 'bg-muted text-ink-muted'}`}>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-ink">{title}</div>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-muted">{children}</p>
      </div>
      {action && <div className="shrink-0 pt-1">{action}</div>}
    </div>
  );
}
