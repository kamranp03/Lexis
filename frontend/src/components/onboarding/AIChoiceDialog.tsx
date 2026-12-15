import { useState } from 'react';
import { Cloud, Cpu, KeyRound, TriangleAlert, ArrowRight } from 'lucide-react';
import { DESKTOP, errorMessage, updateAISettings, type AISettings, type AIMode } from '../../api/client';
import { useAppStore } from '../../stores/appStore';
import { toast } from '../../stores/toastStore';
import { AI_CHOSEN_KEY } from '../../views/AISettingsView';
import { CloseButton, Modal } from '../ui/controls';

/** First run: the user hasn't picked an AI option yet. Explains the choice and what needs AI. */
/** onDone(setupOpened): true when we sent the user to Settings to finish the setup. */
export function AIChoiceDialog({ settings, onDone }: { settings: AISettings; onDone: (setupOpened: boolean) => void }) {
  const openSettings = useAppStore((s) => s.openSettings);
  const setAIPreset = useAppStore((s) => s.setAIPreset);
  const cloudOk = settings.options.cloud_available;
  const [pick, setPick] = useState<AIMode>(cloudOk ? 'cloud' : DESKTOP ? 'local' : 'own_key');
  const [busy, setBusy] = useState(false);

  const options: { id: AIMode; title: string; tag: string; desc: string; icon: typeof Cloud; disabled?: string }[] = [
    {
      id: 'cloud', title: 'Lexis Cloud AI', tag: `Free · ${settings.cloud_usage.limit || 50} a day`, icon: Cloud,
      desc: DESKTOP ? 'Nothing to install. Sign in with a free Lexis account.' : 'Ready now. Nothing to set up.',
      disabled: cloudOk ? undefined : 'Not available on this server',
    },
    {
      id: 'local', title: 'Private Local AI', tag: 'Fully private', icon: Cpu,
      desc: 'Runs on your computer with Ollama. Works offline; nothing leaves your machine.',
      disabled: settings.options.local_allowed ? undefined : 'Desktop app only',
    },
    { id: 'own_key', title: 'My own API key', tag: 'No limits', icon: KeyRound, desc: 'Use an OpenAI, Claude or Groq key. Your provider bills you directly.' },
  ];

  const later = () => onDone(false);

  const confirm = async () => {
    // Cloud on the web works straight away; everything else needs a step in Settings (sign-in, Ollama, a key).
    if (pick === 'cloud' && !settings.options.cloud_needs_login) {
      setBusy(true);
      try {
        await updateAISettings({ mode: 'cloud' });
        localStorage.setItem(AI_CHOSEN_KEY, '1');
        toast.success('Lexis Cloud AI is on', 'You can change this any time in Settings → AI.');
        onDone(false);
      } catch (e) { toast.error("Couldn't save your choice", errorMessage(e)); }
      setBusy(false);
      return;
    }
    setAIPreset(pick);
    openSettings('ai');
    onDone(true);
  };

  return (
    <Modal open onClose={later} labelledBy="ai-choice-title" width={560}>
      <div className="flex items-start gap-3 px-6 pb-4 pt-6">
        <div className="min-w-0 flex-1">
          <h2 id="ai-choice-title" className="font-display text-[17px] font-medium tracking-[-0.01em] text-ink">Choose how Lexis's AI works</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
            Writing queries from plain English, Explain, Fix, Optimize and the assistant all need an AI. Pick one; you can change it any time.
          </p>
        </div>
        <CloseButton onClick={later} label="Not now" />
      </div>

      <div role="radiogroup" aria-label="AI option" className="flex flex-col gap-2 px-6">
        {options.map(({ id, title, tag, desc, icon: Icon, disabled }) => {
          const selected = pick === id;
          return (
            <button
              key={id} type="button" role="radio" aria-checked={selected} disabled={!!disabled}
              onClick={() => setPick(id)}
              className={`flex items-start gap-3.5 rounded-[12px] border p-3.5 text-left transition-[border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50 ${
                selected ? 'border-accent shadow-[0_0_0_3px_var(--color-accent-soft)]' : 'border-line hover:border-line-strong'
              }`}
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] ${selected ? 'bg-accent-soft text-accent' : 'bg-muted text-ink-muted'}`}>
                <Icon size={17} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-[13.5px] font-medium text-ink">{title}</span>
                  <span className="rounded-full border border-line px-1.5 py-px text-[10.5px] text-ink-muted">{disabled ?? tag}</span>
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-muted">{desc}</span>
              </span>
              <span className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-accent bg-accent' : 'border-line-strong'}`}>
                {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mx-6 mt-4 flex items-start gap-2.5 rounded-[10px] border border-line bg-subtle px-3 py-2.5 text-[12px] leading-relaxed text-ink-muted">
        <TriangleAlert size={14} className="mt-px shrink-0 text-warn" />
        <span>Until you choose, AI features won't work. Connecting databases, the schema diagram, the SQL console and history work without AI.</span>
      </div>

      <div className="mt-5 flex items-center gap-2 border-t border-line bg-subtle px-6 py-3.5">
        <button className="btn btn-ghost" onClick={later}>Not now</button>
        <button className="btn btn-dark ml-auto" onClick={confirm} disabled={busy}>
          {busy ? 'Saving…' : pick === 'cloud' && !settings.options.cloud_needs_login ? 'Use Lexis Cloud AI' : 'Continue setup'}
          {!busy && <ArrowRight size={14} />}
        </button>
      </div>
    </Modal>
  );
}
