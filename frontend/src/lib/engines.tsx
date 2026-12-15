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

/** True when a query only reads data, so it may run without the user pressing Run. */
export function isReadOnlyQuery(query: string, dbType: string): boolean {
  if (dbType === 'mongodb') {
    try {
      const method = (JSON.parse(query) as { method?: string }).method ?? 'find';
      return ['find', 'aggregate', 'countDocuments'].includes(method);
    } catch { return false; }
  }
  // Strip comments and string literals so keywords inside them don't count.
  const q = query.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''").trim().toUpperCase();
  if (!/^(SELECT|WITH|EXPLAIN|SHOW|DESCRIBE)\b/.test(q)) return false;
  if (q.replace(/;\s*$/, '').includes(';')) return false; // several statements
  return !/\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|INTO)\b/.test(q);
}

/** Turn a raw driver error ("Could not connect: connection to server at … timeout expired") into one plain sentence. */
export function friendlyDbError(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes('timeout') || m.includes('timed out')) return "The database didn't respond in time. Check that it's running and that its address and port are right.";
  if (m.includes('password authentication failed') || m.includes('access denied') || m.includes('authentication failed') || m.includes('ora-01017')) return 'The username or password was rejected. Edit the connection and check them.';
  if (m.includes('does not exist') || m.includes('unknown database')) return "That database name doesn't exist on the server. Edit the connection and check the name.";
  if (m.includes('could not translate host') || m.includes('name or service not known') || m.includes('getaddrinfo') || m.includes('could not find host')) return "The host name couldn't be found. Check the address in the connection.";
  if (m.includes('ssl')) return 'The server requires a secure (SSL) connection. Add ?sslmode=require to the connection string.';
  if (m.includes('refused')) return 'The server refused the connection. Check that the database is running and accepts outside connections.';
  const first = raw.replace(/^Could not connect:\s*/i, '').split('\n')[0];
  return first.length > 180 ? `${first.slice(0, 177)}…` : first;
}
