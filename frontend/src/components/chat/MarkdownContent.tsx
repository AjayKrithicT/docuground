'use client';

import type { Components } from 'react-markdown';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

interface MarkdownContentProps {
  content: string;
}

const MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mb-2.5 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => (
    <ol className="mb-2.5 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  code: ({ children }) => (
    <code className="rounded bg-slate-950/80 px-1.5 py-0.5 font-mono text-xs text-emerald-300">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="my-2.5 overflow-x-auto rounded-lg border border-slate-700/70 bg-slate-950 p-3 text-xs text-slate-200">
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2.5 border-l-2 border-emerald-500/60 pl-3 text-slate-300">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-slate-700/80">
      <table className="min-w-full divide-y divide-slate-700 text-left text-xs">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-slate-950/80 text-slate-200">{children}</thead>,
  tbody: ({ children }) => <tbody className="divide-y divide-slate-800 bg-slate-900/40">{children}</tbody>,
  tr: ({ children }) => <tr>{children}</tr>,
  th: ({ children }) => (
    <th className="px-3 py-2 font-semibold uppercase tracking-wider text-slate-300">{children}</th>
  ),
  td: ({ children }) => <td className="px-3 py-2 text-slate-200">{children}</td>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-emerald-400 underline decoration-emerald-500/40 underline-offset-2 hover:text-emerald-300"
    >
      {children}
    </a>
  ),
};

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="text-sm text-slate-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={MARKDOWN_COMPONENTS}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
