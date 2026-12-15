import { useEffect, useRef, type ReactNode } from 'react';
import { X, CircleAlert, CircleCheck, Info } from 'lucide-react';

/** On/off switch. Labelled by the surrounding SettingRow (or `label`). */
export function Switch({ checked, onChange, label, disabled = false }: {
  checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[20px] w-[34px] shrink-0 items-center rounded-full transition-colors duration-150 disabled:opacity-40 ${
        checked ? 'bg-accent' : 'bg-line-strong'
      }`}
    >
      <span
        className={`h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.2)] transition-transform duration-150 ${
          checked ? 'translate-x-[16px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

/** One line of a settings card: title + description on the left, the control on the right. */
export function SettingRow({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-line px-5 py-4 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-ink">{title}</div>
        {description && <div className="mt-0.5 max-w-[460px] text-[12.5px] leading-relaxed text-ink-muted">{description}</div>}
      </div>
      {children && <div className="flex shrink-0 items-center pt-0.5">{children}</div>}
    </div>
  );
}

/** Section heading above a settings card. */
export function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-3 mt-8 first:mt-0">
      <h2 className="text-[13.5px] font-medium text-ink">{title}</h2>
      {description && <p className="mt-0.5 text-[12.5px] text-ink-muted">{description}</p>}
    </div>
  );
}

/** Centered dialog with a dimmed backdrop. Esc and backdrop click close it; focus moves inside. */
export function Modal({ open, onClose, labelledBy, width = 560, children }: {
  open: boolean; onClose: () => void; labelledBy: string; width?: number; children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,10,12,.42)] p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="pop-enter flex max-h-[min(720px,calc(100vh-32px))] w-full flex-col overflow-hidden rounded-[14px] border border-line bg-surface shadow-e3 outline-none"
        style={{ maxWidth: width }}
      >
        {children}
      </div>
    </div>
  );
}

export function CloseButton({ onClick, label = 'Close' }: { onClick: () => void; label?: string }) {
  return <button className="icon-btn" onClick={onClick} aria-label={label} title={label}><X size={15} /></button>;
}

/** Inline message inside a form (validation, field problems). Action results use toast() instead. */
export function Notice({ tone, children }: { tone: 'ok' | 'error' | 'info'; children: ReactNode }) {
  const Icon = tone === 'ok' ? CircleCheck : tone === 'error' ? CircleAlert : Info;
  const iconCls = tone === 'ok' ? 'text-pos' : tone === 'error' ? 'text-neg' : 'text-accent';
  return (
    <div className="flex items-start gap-2.5 rounded-[10px] border border-line bg-subtle px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-2" role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={15} strokeWidth={2} className={`mt-px shrink-0 ${iconCls}`} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
