import { useState } from 'react';
import { ChevronRight, ChevronDown, FileJson } from 'lucide-react';
import type { QueryResult } from '../../api/client';

export function DocumentView({ result }: { result: QueryResult }) {
  const documents = result.documents || [];
  if (documents.length === 0) return <div className="p-4 text-[12.5px] text-ink-muted">No documents returned.</div>;

  return (
    <div className="h-full space-y-1.5 overflow-auto p-3">
      {documents.map((doc, i) => <DocumentItem key={i} index={i} data={doc} />)}
    </div>
  );
}

function DocumentItem({ index, data }: { index: number; data: Record<string, unknown> }) {
  const [expanded, setExpanded] = useState(index < 5);
  return (
    <div className="overflow-hidden rounded-[8px] border border-line">
      <button onClick={() => setExpanded(!expanded)} className="flex w-full items-center gap-2 px-3 py-2 text-[12px] text-ink-2 hover:bg-subtle">
        <span className="text-ink-faint">{expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</span>
        <FileJson size={13} className="text-ink-faint" />
        <span className="font-medium">Document {index + 1}</span>
        {data._id != null && <span className="font-mono text-[11px] text-ink-faint">{String(data._id as string)}</span>}
        <span className="ml-auto text-[11px] text-ink-faint">{Object.keys(data).length} fields</span>
      </button>
      {expanded && (
        <div className="border-t border-line bg-subtle px-3 py-2 font-mono">
          <JsonTree data={data} depth={0} />
        </div>
      )}
    </div>
  );
}

function JsonTree({ data, depth }: { data: unknown; depth: number }) {
  if (data === null) return <span className="text-[11.5px] italic text-ink-faint">null</span>;
  if (typeof data === 'boolean') return <span className="text-[11.5px] text-[#b5603a]">{String(data)}</span>;
  if (typeof data === 'number') return <span className="text-[11.5px] text-accent">{data}</span>;
  if (typeof data === 'string') return <span className="text-[11.5px] text-pos">"{data}"</span>;

  if (Array.isArray(data)) {
    return (
      <Collapsible label={`Array(${data.length})`} depth={depth}>
        {data.map((item, i) => (
          <div key={i} className="flex gap-1.5 pl-3"><span className="shrink-0 text-[11.5px] text-ink-faint">{i}:</span><JsonTree data={item} depth={depth + 1} /></div>
        ))}
      </Collapsible>
    );
  }
  if (typeof data === 'object') {
    const entries = Object.entries(data as Record<string, unknown>);
    return (
      <Collapsible label={`{${entries.length}}`} depth={depth}>
        {entries.map(([k, v]) => (
          <div key={k} className="flex gap-1.5 pl-3 leading-6"><span className="shrink-0 text-[11.5px] text-ink-2">{k}:</span><JsonTree data={v} depth={depth + 1} /></div>
        ))}
      </Collapsible>
    );
  }
  return <span className="text-[11.5px]">{String(data)}</span>;
}

function Collapsible({ label, depth, children }: { label: string; depth: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(depth < 2);
  return (
    <div>
      <button onClick={() => setOpen(!open)} className="flex items-center gap-0.5 text-[11.5px] text-ink-faint hover:text-ink">
        {open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}{label}
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}
