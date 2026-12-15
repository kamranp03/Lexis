import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useToastStore, type ToastTone } from '../../stores/toastStore';

const ICON: Record<ToastTone, { icon: typeof Info; cls: string }> = {
  error: { icon: CircleAlert, cls: 'text-neg' },
  success: { icon: CircleCheck, cls: 'text-pos' },
  info: { icon: Info, cls: 'text-accent' },
  warning: { icon: TriangleAlert, cls: 'text-warn' },
};

/** Stack of light notifications, top right under the top bar. */
export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="pointer-events-none fixed right-4 top-14 z-[70] flex w-[360px] max-w-[calc(100vw-32px)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const { icon: Icon, cls } = ICON[t.tone];
        return (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="pop-enter pointer-events-auto flex items-start gap-3 rounded-[12px] border border-line bg-surface px-3.5 py-3 shadow-e3"
          >
            <Icon size={16} strokeWidth={2} className={`mt-px shrink-0 ${cls}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-ink">{t.title}</div>
              {t.detail && <div className="mt-0.5 break-words text-[12.5px] leading-relaxed text-ink-muted">{t.detail}</div>}
              {t.action && (
                <button className="mt-2 text-[12.5px] font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink" onClick={() => { t.action!.run(); dismiss(t.id); }}>
                  {t.action.label}
                </button>
              )}
            </div>
            <button className="-mr-1 -mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-ink-faint hover:bg-hover hover:text-ink" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
