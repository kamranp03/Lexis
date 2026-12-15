/**
 * The Lexis mark: a dark tile with three lines of "text", the last one blue.
 * `animated` writes the lines out in turn (CSS in index.css: .lx-mark) and is the
 * app's loading indicator everywhere: boot splash, view loaders, the sidebar logo.
 */
export function LogoMark({ size = 24, animated = false }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={animated ? 'lx-mark is-animated' : 'lx-mark'}>
      <rect width="32" height="32" rx="8" fill="var(--color-ink)" />
      <rect className="lx-bar lx-bar-1" x="8.5" y="9" width="15" height="3.6" rx="1.8" fill="var(--color-surface)" />
      <rect className="lx-bar lx-bar-2" x="8.5" y="14.2" width="15" height="3.6" rx="1.8" fill="var(--color-surface)" fillOpacity="0.72" />
      <rect className="lx-bar lx-bar-3" x="8.5" y="19.4" width="9" height="3.6" rx="1.8" fill="#60a5fa" />
    </svg>
  );
}

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} />
      <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">Lexis</span>
    </span>
  );
}

/** Inline loading state for a view or panel: the animated mark plus an optional line of text. */
export function LogoLoader({ label, detail, size = 32 }: { label?: string; detail?: string; size?: number }) {
  return (
    <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
      <LogoMark size={size} animated />
      {label && <p className="mt-3.5 text-[13px] text-ink-muted">{label}</p>}
      {detail && <p className="mt-1 max-w-[320px] text-[12px] text-ink-faint">{detail}</p>}
    </div>
  );
}
