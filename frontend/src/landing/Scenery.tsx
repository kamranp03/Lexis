/** Soft painted landscape used behind product shots. Pure SVG, no image requests. */
export function Scenery({ variant = 'day', className = '' }: { variant?: 'day' | 'dusk'; className?: string }) {
  const id = variant;
  const sky = variant === 'day'
    ? ['#c9dcf2', '#e3ecf6', '#f4f1e8']
    : ['#2a3346', '#46506a', '#8a8aa0'];
  const hills = variant === 'day'
    ? ['#c6d3e3', '#bccfb5', '#a7bf9e', '#8fab87']
    : ['#3d4660', '#3a4a4f', '#33443f', '#2a3833'];

  return (
    <svg className={className} viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="0.55" stopColor={sky[1]} />
          <stop offset="1" stopColor={sky[2]} />
        </linearGradient>
        <filter id={`soft-${id}`} x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="16" /></filter>
        <filter id={`grain-${id}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.5 0" />
        </filter>
      </defs>

      <rect width="1200" height="640" fill={`url(#sky-${id})`} />
      <circle cx="900" cy="170" r="200" fill="#ffffff" opacity={variant === 'day' ? 0.45 : 0.08} filter={`url(#soft-${id})`} />

      <g fill="#ffffff" opacity={variant === 'day' ? 0.75 : 0.12} filter={`url(#soft-${id})`}>
        <ellipse cx="220" cy="130" rx="170" ry="34" />
        <ellipse cx="330" cy="105" rx="110" ry="30" />
        <ellipse cx="760" cy="90" rx="150" ry="26" />
        <ellipse cx="1040" cy="250" rx="190" ry="30" />
        <ellipse cx="520" cy="230" rx="120" ry="20" />
      </g>

      <path d="M0 400 L140 330 L250 372 L390 300 L520 360 L640 318 L780 372 L900 326 L1040 376 L1200 330 L1200 640 L0 640 Z" fill={hills[0]} opacity="0.85" />
      <path d="M0 450 C 180 400, 320 420, 470 440 S 760 470, 900 430 S 1120 400, 1200 420 L1200 640 L0 640 Z" fill={hills[1]} />
      <path d="M0 500 C 220 470, 380 500, 560 490 S 880 450, 1200 480 L1200 640 L0 640 Z" fill={hills[2]} />
      <path d="M0 560 C 260 530, 520 560, 760 548 S 1060 528, 1200 540 L1200 640 L0 640 Z" fill={hills[3]} />

      {variant === 'day' && (
        <g opacity="0.9">
          {Array.from({ length: 70 }).map((_, i) => {
            const x = (i * 173) % 1200; const y = 560 + ((i * 37) % 70);
            const c = ['#f4c7c3', '#f7e3a1', '#ffffff', '#d9c7ef'][i % 4];
            return <circle key={i} cx={x} cy={y} r={2 + (i % 3)} fill={c} />;
          })}
        </g>
      )}

      <rect width="1200" height="640" filter={`url(#grain-${id})`} opacity="0.07" />
    </svg>
  );
}
