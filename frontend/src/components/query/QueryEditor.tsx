import { useEffect, useRef } from 'react';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { sql } from '@codemirror/lang-sql';
import { json } from '@codemirror/lang-json';
import { useAppStore } from '../../stores/appStore';

interface Props {
  onExecute: () => void;
}

const editorTheme = EditorView.theme({
  '&': { height: '100%', background: 'var(--color-surface)', color: 'var(--color-ink)' },
  '.cm-content': { caretColor: 'var(--color-accent)', padding: '10px 0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--color-accent)', borderLeftWidth: '2px' },
  '.cm-gutters': {
    background: 'var(--color-surface)', color: 'var(--color-ink-faint)', border: 'none',
    paddingLeft: '6px',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '28px', paddingRight: '10px', fontSize: '11.5px' },
  '.cm-foldGutter .cm-gutterElement': { color: 'var(--color-ink-faint)' },
  '.cm-activeLine': { background: 'var(--color-subtle)' },
  '.cm-activeLineGutter': { background: 'transparent', color: 'var(--color-ink-muted)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { background: 'var(--color-accent-line) !important' },
  '.cm-line': { paddingLeft: '10px' },
  '.cm-placeholder': { color: 'var(--color-ink-faint)' },
  '.cm-tooltip': { background: 'var(--color-surface)', border: '1px solid var(--color-line)', borderRadius: '8px', boxShadow: 'var(--shadow-e2)', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { background: 'var(--color-accent-soft)', color: 'var(--color-ink)' },
  '.cm-matchingBracket': { background: 'var(--color-accent-soft) !important', outline: 'none' },
});

export function QueryEditor({ onExecute }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const runRef = useRef(onExecute);
  useEffect(() => { runRef.current = onExecute; });
  const { queryText, setQueryText, activeConnection, tables } = useAppStore();
  const fontSize = useAppStore((s) => s.prefs.editorFontSize);
  const isMongo = activeConnection?.db_type === 'mongodb';
  const internalChangeRef = useRef(false);
  const tableKey = tables.map((t) => t.name).join(',');

  useEffect(() => {
    if (!containerRef.current) return;
    const schema = Object.fromEntries(tables.map((t) => [t.name, [] as string[]]));
    const state = EditorState.create({
      doc: useAppStore.getState().queryText,
      extensions: [
        keymap.of([{ key: 'Mod-Enter', run: () => { runRef.current(); return true; } }]),
        basicSetup,
        isMongo ? json() : sql({ schema, upperCaseKeywords: true }),
        placeholder(isMongo ? '{ "collection": "users", "method": "find", "filter": {} }' : 'SELECT * FROM table_name LIMIT 100;'),
        editorTheme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            internalChangeRef.current = true;
            setQueryText(update.state.doc.toString());
          }
        }),
      ],
    });
    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;
    return () => { view.destroy(); };
  }, [activeConnection?.id, tableKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync external changes (explorer, history, generated queries) into the editor.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (internalChangeRef.current) { internalChangeRef.current = false; return; }
    const current = view.state.doc.toString();
    if (current !== queryText) view.dispatch({ changes: { from: 0, to: current.length, insert: queryText } });
  }, [queryText]);

  return <div ref={containerRef} className="h-full" style={{ '--editor-font-size': `${fontSize}px` } as React.CSSProperties} />;
}
