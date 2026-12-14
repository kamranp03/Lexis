import { SiSupabase, SiPlanetscale, SiMongodb } from 'react-icons/si';
import { Cloud } from 'lucide-react';
import type { Connection } from '../../api/client';
import { guessProvider, type CloudProviderId } from '../connections/cloudProviders';
import { EngineTile } from './EngineTile';

/** Neon has no icon in react-icons: a simple N mark in Neon green. */
function NeonMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8.9c0 1.9-2.4 2.7-3.5 1.2L11 8.2V19a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 18.5z" fill="#00e599" />
      <path d="M16 3h1.5A2.5 2.5 0 0 1 20 5.5v8.9c0 1.9-2.4 2.7-3.5 1.2" fill="#00b87a" />
    </svg>
  );
}

const LOGOS: Record<CloudProviderId, (p: { size: number }) => React.ReactElement> = {
  supabase: ({ size }) => <SiSupabase size={size} color="#3ecf8e" />,
  neon: ({ size }) => <NeonMark size={size} />,
  atlas: ({ size }) => <SiMongodb size={size} color="#13aa52" />,
  planetscale: ({ size }) => <SiPlanetscale size={size} className="text-ink" />,
  other: ({ size }) => <Cloud size={size} className="text-ink-muted" strokeWidth={1.75} />,
};

/** Cloud provider logo on the same neutral tile as engine logos. */
export function ProviderTile({ id, size = 28 }: { id: CloudProviderId; size?: number }) {
  const Logo = LOGOS[id];
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-[7px] border border-line bg-surface" style={{ width: size, height: size }}>
      <Logo size={Math.round(size * 0.55)} />
    </span>
  );
}

/** A saved connection's logo: the cloud provider if we recognise the host, else the engine. */
export function ConnectionTile({ c, size = 28 }: { c: Pick<Connection, 'db_type' | 'config'>; size?: number }) {
  const target = c.config.uri || (c.config.host ? `db://${c.config.host}` : '');
  const provider = target ? guessProvider(target) : 'other';
  return provider !== 'other' ? <ProviderTile id={provider} size={size} /> : <EngineTile id={c.db_type} size={size} />;
}
