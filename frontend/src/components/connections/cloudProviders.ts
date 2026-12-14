import type { EngineId } from '../../lib/engines';

export type CloudProviderId = 'supabase' | 'neon' | 'atlas' | 'planetscale' | 'other';

export interface CloudProvider {
  id: CloudProviderId;
  label: string;
  engine: EngineId | null; // icon only; the real engine is detected from the string
  hosts: string[];         // host suffixes, to recognise a saved connection
  example: string;
  steps: string[];
}

export const CLOUD_PROVIDERS: CloudProvider[] = [
  {
    id: 'supabase', label: 'Supabase', engine: 'postgresql', hosts: ['supabase.co', 'supabase.com'],
    example: 'postgresql://postgres.abcd:password@aws-0-region.pooler.supabase.com:5432/postgres',
    steps: [
      'Open your project and click Connect (top bar).',
      'Choose “Session pooler” and copy the URI.',
      'Replace [YOUR-PASSWORD] with your database password.',
    ],
  },
  {
    id: 'neon', label: 'Neon', engine: 'postgresql', hosts: ['neon.tech'],
    example: 'postgresql://user:password@ep-name-123.region.aws.neon.tech/neondb?sslmode=require',
    steps: [
      'Open your project dashboard and click Connect.',
      'Copy the connection string (it already includes the password).',
    ],
  },
  {
    id: 'atlas', label: 'MongoDB Atlas', engine: 'mongodb', hosts: ['mongodb.net'],
    example: 'mongodb+srv://user:password@cluster0.abcde.mongodb.net/mydb',
    steps: [
      'Open your cluster → Connect → Drivers, and copy the mongodb+srv:// string.',
      'Replace <db_password> with your password, and add the database name after “.net/”.',
      'In Network Access, allow access from anywhere (0.0.0.0/0) so Lexis can reach it.',
    ],
  },
  {
    id: 'planetscale', label: 'PlanetScale', engine: 'mysql', hosts: ['psdb.cloud', 'planetscale.com'],
    example: 'mysql://user:password@aws.connect.psdb.cloud/mydb?sslaccept=strict',
    steps: [
      'Open your database → Connect → create a password.',
      'Pick “Other” / “General” and copy the mysql:// connection string.',
    ],
  },
  {
    id: 'other', label: 'Other', engine: null, hosts: [],
    example: 'postgresql://user:password@host:5432/db  ·  mysql://…  ·  mongodb+srv://…',
    steps: [
      'Any PostgreSQL, MySQL or MongoDB reachable from the internet (AWS RDS, Railway, Aiven, Render…).',
      'Copy the connection string from your provider’s dashboard.',
      'Make sure it allows outside connections (public access / IP allow list).',
    ],
  },
];

/** Which engine a connection string is for, from its scheme. */
export function detectEngine(uri: string): EngineId | null {
  const scheme = uri.trim().toLowerCase().split('://')[0];
  if (scheme === 'postgres' || scheme === 'postgresql') return 'postgresql';
  if (scheme === 'mysql') return 'mysql';
  if (scheme === 'mongodb' || scheme === 'mongodb+srv') return 'mongodb';
  return null;
}

const hostOf = (uri: string): string => {
  const afterScheme = uri.trim().split('://')[1] ?? '';
  const authority = afterScheme.split(/[/?#]/)[0];
  return (authority.split('@').pop() ?? '').split(',')[0].split(':')[0].toLowerCase();
};

export function guessProvider(uri: string): CloudProviderId {
  const host = hostOf(uri);
  return CLOUD_PROVIDERS.find((p) => p.hosts.some((h) => host.endsWith(h)))?.id ?? 'other';
}

/** A short problem description, or null if the string looks usable. */
export function checkConnectionString(uri: string): string | null {
  const s = uri.trim();
  if (!detectEngine(s)) return 'Paste a connection string that starts with postgresql://, mysql:// or mongodb+srv://';
  if (/\[YOUR-PASSWORD\]|<db_password>|<password>|YOUR_PASSWORD/i.test(s)) return 'Replace the password placeholder with your real database password.';
  if (!hostOf(s)) return 'This connection string has no host.';
  return null;
}

/** e.g. "Supabase · postgres" */
export function defaultName(provider: CloudProviderId, uri: string): string {
  const label = CLOUD_PROVIDERS.find((p) => p.id === provider)?.label ?? 'Database';
  const afterHost = (uri.trim().split('://')[1] ?? '').split('/')[1] ?? '';
  const db = decodeURIComponent(afterHost.split(/[?#]/)[0] || '');
  return provider === 'other' ? (db || hostOf(uri) || 'Database') : db ? `${label} · ${db}` : label;
}
