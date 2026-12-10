export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-ink)" />
      <rect x="8.5" y="9" width="15" height="3.6" rx="1.8" fill="var(--color-surface)" />
      <rect x="8.5" y="14.2" width="15" height="3.6" rx="1.8" fill="var(--color-surface)" fillOpacity="0.72" />
      <rect x="8.5" y="19.4" width="9" height="3.6" rx="1.8" fill="#60a5fa" />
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
