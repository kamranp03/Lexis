import type { TableDetail } from '../api/client';

/** Primary-key columns, read from whatever each engine reports as an index. */
export function primaryColumns(d: TableDetail): Set<string> {
  const out = new Set<string>();
  for (const idx of d.indexes || []) {
    const name = (idx.name || '').toLowerCase();
    if (name === 'primary' && idx.definition) {
      // MySQL: "id,other"
      idx.definition.split(',').forEach((c) => out.add(c.trim()));
    } else if (name.endsWith('pkey') && idx.definition) {
      // PostgreSQL: "CREATE UNIQUE INDEX t_pkey ON public.t USING btree (id)"
      const m = idx.definition.match(/\(([^)]+)\)\s*$/);
      m?.[1].split(',').forEach((c) => out.add(c.trim().replace(/^"|"$/g, '')));
    } else if (name === '_id_') {
      out.add('_id');
    }
  }
  if (out.size === 0) {
    const id = d.columns.find((c) => c.name.toLowerCase() === 'id' || c.name === '_id');
    if (id) out.add(id.name);
  }
  return out;
}

export function foreignColumns(d: TableDetail): Map<string, { table: string; column: string }> {
  const m = new Map<string, { table: string; column: string }>();
  for (const fk of d.foreign_keys || []) m.set(fk.column, { table: fk.references_table, column: fk.references_column });
  return m;
}

const TYPE_MAP: Record<string, string> = {
  'CHARACTER VARYING': 'varchar', 'TIMESTAMP WITHOUT TIME ZONE': 'timestamp',
  'TIMESTAMP WITH TIME ZONE': 'timestamptz', 'DOUBLE PRECISION': 'double',
  'CHARACTER': 'char', 'TIME WITHOUT TIME ZONE': 'time', 'USER-DEFINED': 'enum',
};

export function shortType(type: string) {
  const upper = (type || '').toUpperCase().trim();
  return (TYPE_MAP[upper] || type || '').toLowerCase();
}

/** Calm, distinguishable header colours for ERD tables. */
export const TABLE_COLORS = ['#2f6fd6', '#d99a14', '#b5603a', '#2f9a64', '#7357c6', '#21859c', '#c2456a', '#56657a'];

export function tableColor(name: string, all: string[]) {
  const i = all.indexOf(name);
  return TABLE_COLORS[(i < 0 ? 0 : i) % TABLE_COLORS.length];
}
