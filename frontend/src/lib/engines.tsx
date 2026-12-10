import { SiPostgresql, SiMysql, SiMongodb } from 'react-icons/si';
import { Database } from 'lucide-react';

export type EngineId = 'postgresql' | 'mysql' | 'mongodb' | 'oracle';

function oracleGlyph(size: number, color = '#c74634') {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" stroke={color} strokeWidth="2.6" />
    </svg>
  );
}

export const ENGINES: Record<EngineId, {
  label: string; short: string; color: string; port: string; kind: 'SQL' | 'Document';
  Icon: (p: { size?: number }) => React.ReactElement;
}> = {
  postgresql: { label: 'PostgreSQL', short: 'PG', color: '#336791', port: '5432', kind: 'SQL', Icon: ({ size = 14 }) => <SiPostgresql size={size} color="#336791" /> },
  mysql:      { label: 'MySQL',      short: 'MY', color: '#00758f', port: '3306', kind: 'SQL', Icon: ({ size = 14 }) => <SiMysql size={size + 3} color="#00758f" /> },
  mongodb:    { label: 'MongoDB',    short: 'MG', color: '#13aa52', port: '27017', kind: 'Document', Icon: ({ size = 14 }) => <SiMongodb size={size} color="#13aa52" /> },
  oracle:     { label: 'Oracle',     short: 'ORA', color: '#c74634', port: '1521', kind: 'SQL', Icon: ({ size = 14 }) => oracleGlyph(size) },
};

export function engine(id: string) {
  return ENGINES[id as EngineId] ?? {
    label: id, short: id.slice(0, 3).toUpperCase(), color: '#737373', port: '', kind: 'SQL' as const,
    Icon: ({ size = 14 }: { size?: number }) => <Database size={size} />,
  };
}

export function timeAgo(ts?: string) {
  if (!ts) return '—';
  const diff = Date.now() - new Date(ts).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function hostLabel(cfg: { host?: string; port?: number; uri?: string }) {
  if (cfg.uri) {
    try {
      const u = new URL(cfg.uri.replace(/^mongodb\+srv:/, 'https:').replace(/^[a-z]+:/, 'https:'));
      return u.host || 'URI';
    } catch { return 'Connection URI'; }
  }
  return cfg.host ? `${cfg.host}${cfg.port ? `:${cfg.port}` : ''}` : '—';
}

export function quoteIdent(name: string, dbType: string) {
  if (/^[a-z_][a-z0-9_]*$/i.test(name)) return name;
  return dbType === 'mysql' ? `\`${name}\`` : `"${name}"`;
}

export function selectQuery(table: string, dbType: string, limit = 100) {
  if (dbType === 'mongodb') {
    return JSON.stringify({ collection: table, method: 'find', filter: {}, limit: 20 }, null, 2);
  }
  const t = quoteIdent(table, dbType);
  if (dbType === 'oracle') return `SELECT * FROM ${t} FETCH FIRST ${limit} ROWS ONLY`;
  return `SELECT * FROM ${t} LIMIT ${limit};`;
}
