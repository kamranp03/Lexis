import ReactMarkdown from 'react-markdown';

/** Plain, document-style rendering for explanations and query reviews. */
export function Notes({ text }: { text: string }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl px-6 py-5 text-[13px] leading-relaxed text-ink-2">
        <ReactMarkdown
          components={{
            h1: ({ children }) => <h1 className="mb-3 font-display text-[17px] font-medium text-ink">{children}</h1>,
            h2: ({ children }) => <h2 className="mb-2 mt-5 font-display text-[15px] font-medium text-ink">{children}</h2>,
            h3: ({ children }) => <h3 className="mb-1.5 mt-4 text-[12px] font-medium uppercase tracking-[0.04em] text-ink-muted">{children}</h3>,
            p: ({ children }) => <p className="mb-3">{children}</p>,
            strong: ({ children }) => <strong className="font-medium text-ink">{children}</strong>,
            ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 marker:text-ink-faint">{children}</ul>,
            ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 marker:text-ink-faint">{children}</ol>,
            code: ({ children, className }) => className?.includes('language-')
              ? <pre className="my-3 overflow-x-auto rounded-[8px] border border-line bg-subtle px-4 py-3 font-mono text-[12px] text-ink"><code>{children}</code></pre>
              : <code className="rounded-[4px] border border-line bg-subtle px-1 py-px font-mono text-[12px] text-ink">{children}</code>,
            table: ({ children }) => <div className="my-3 overflow-x-auto rounded-[8px] border border-line"><table className="w-full border-collapse text-[12px]">{children}</table></div>,
            th: ({ children }) => <th className="border-b border-line bg-subtle px-3 py-2 text-left font-medium text-ink-muted">{children}</th>,
            td: ({ children }) => <td className="border-b border-line px-3 py-2">{children}</td>,
            blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-line-strong pl-3 text-ink-muted">{children}</blockquote>,
            hr: () => <hr className="my-4 border-line" />,
          }}
        >
          {text}
        </ReactMarkdown>
      </div>
    </div>
  );
}
