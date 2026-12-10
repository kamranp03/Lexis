import { engine } from '../../lib/engines';

/** Engine logo on a neutral tile; keeps brand colours small so the UI stays calm. */
export function EngineTile({ id, size = 28 }: { id: string; size?: number }) {
  const e = engine(id);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[7px] border border-line bg-surface"
      style={{ width: size, height: size }}
    >
      <e.Icon size={Math.round(size * 0.5)} />
    </span>
  );
}
