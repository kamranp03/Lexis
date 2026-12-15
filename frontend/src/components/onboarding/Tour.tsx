import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { LogoMark } from '../brand/Logo';
import { TOUR_SEEN_KEY } from './onboardingKeys';


type Side = 'right' | 'bottom-left' | 'top-left' | 'center';
interface Step { target?: string; side: Side; title: string; body: string }

const STEPS: Step[] = [
  { side: 'center', title: 'Welcome to Lexis', body: 'A quick look at where everything lives. It takes under a minute, and you can replay it from Settings.' },
  { target: 'nav-databases', side: 'right', title: 'Databases', body: 'Every database you connect, with its status and recent query activity. Start here each time.' },
  { target: 'add-database', side: 'bottom-left', title: 'Add a database', body: 'Paste a connection string (or enter host details) and Lexis detects the engine. Passwords are encrypted.' },
  { target: 'nav-schema', side: 'right', title: 'Schema', body: 'Your tables and their relations as a diagram. Drag tables to arrange them; double-click one to query it.' },
  { target: 'nav-console', side: 'right', title: 'SQL console', body: 'Ask in plain English at the top and Lexis writes the query, or write SQL yourself and press Ctrl + Enter. Explain, Optimize and Fix sit above the editor.' },
  { target: 'nav-history', side: 'right', title: 'History', body: 'Every query you ran, with its timing. Star the ones you reuse and open them again in one click.' },
  { target: 'nav-settings', side: 'right', title: 'Settings', body: 'Choose which AI answers, switch the theme and see exactly what Lexis stores about you.' },
  { target: 'account', side: 'right', title: 'Your account', body: 'Privacy details, light or dark theme and sign out live here.' },
  { target: 'help', side: 'top-left', title: 'Stuck? Ask', body: 'The assistant answers questions about Lexis any time. It sees only your chat, never your databases.' },
];

const PAD = 6;
const CARD_W = 320;

/** Step-by-step spotlight over the real interface. */
export function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const measure = useCallback(() => {
    const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null;
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step.target]);

  useLayoutEffect(() => { measure(); }, [measure]); // eslint-disable-line react-hooks/set-state-in-effect -- reads the target's position from the DOM
  useEffect(() => {
    const t = setTimeout(measure, 260); // after the sidebar's open animation
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [measure]);

  const finish = useCallback(() => { localStorage.setItem(TOUR_SEEN_KEY, '1'); onClose(); }, [onClose]);
  const next = useCallback(() => (last ? finish() : setI((n) => n + 1)), [last, finish]);
  const back = useCallback(() => setI((n) => Math.max(0, n - 1)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, next, back]);

  // A step whose element isn't on screen falls back to a centered card.
  const side: Side = rect ? step.side : 'center';
  const card = cardPosition(side, rect);

  return (
    <div className="fixed inset-0 z-[65]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* Dim everything except the highlighted element */}
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-[10px] transition-all duration-300 ease-[var(--ease-out-quint)]"
          style={{
            left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
            boxShadow: '0 0 0 2px var(--color-accent), 0 0 0 9999px rgba(10,10,12,.55)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-[rgba(10,10,12,.55)]" />
      )}

      <div
        key={i}
        className="pop-enter absolute rounded-[14px] border border-line bg-surface p-5 shadow-e3"
        style={{ width: CARD_W, ...card }}
      >
        {side === 'center' && <div className="mb-4"><LogoMark size={36} /></div>}
        <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint tnum">{i + 1} of {STEPS.length}</div>
        <h2 id="tour-title" className="mt-1 font-display text-[16px] font-medium tracking-[-0.01em] text-ink">{step.title}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{step.body}</p>

        <div className="mt-4 flex items-center gap-1" aria-hidden="true">
          {STEPS.map((_, n) => <span key={n} className={`h-1 rounded-full transition-all ${n === i ? 'w-4 bg-ink' : 'w-1 bg-line-strong'}`} />)}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {!last && <button className="text-[12.5px] text-ink-muted hover:text-ink" onClick={finish}>Skip tour</button>}
          <div className="ml-auto flex items-center gap-1.5">
            {i > 0 && <button className="btn btn-ghost btn-sm" onClick={back} aria-label="Previous step"><ArrowLeft size={13} /></button>}
            <button className="btn btn-dark btn-sm" onClick={next} autoFocus>
              {last ? 'Finish' : i === 0 ? 'Start tour' : 'Next'} {!last && <ArrowRight size={13} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function cardPosition(side: Side, r: DOMRect | null): React.CSSProperties {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (!r || side === 'center') return { left: (vw - CARD_W) / 2, top: Math.max(24, vh / 2 - 130) };
  const clampTop = (t: number) => Math.min(Math.max(16, t), vh - 260);
  if (side === 'right') return { left: r.right + PAD + 14, top: clampTop(r.top + r.height / 2 - 70) };
  if (side === 'bottom-left') return { left: Math.max(16, r.right - CARD_W), top: r.bottom + PAD + 12 };
  return { left: Math.max(16, r.right - CARD_W), top: Math.max(16, r.top - PAD - 12 - 230) }; // top-left
}
