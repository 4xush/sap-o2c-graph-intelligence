"use client";

import { useState } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const agentMarkdownComponents: Components = {
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="min-w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-gray-50">{children}</thead>,
  th: ({ children }) => (
    <th className="border border-gray-200 px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-gray-600">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-gray-200 px-3 py-2 text-gray-800">{children}</td>
  ),
  tr: ({ children }) => <tr className="even:bg-gray-50">{children}</tr>,
  p: ({ children }) => <p className="mb-2 leading-relaxed">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-gray-900">{children}</strong>,
  ul: ({ children }) => <ul className="mb-2 list-inside list-disc space-y-1">{children}</ul>,
  li: ({ children }) => <li className="text-gray-700">{children}</li>,
  ol: ({ children }) => <ol className="mb-2 list-inside list-decimal space-y-1">{children}</ol>,
  h1: ({ children }) => (
    <h3 className="mb-2 mt-3 text-base font-semibold text-gray-900 first:mt-0">{children}</h3>
  ),
  h2: ({ children }) => (
    <h4 className="mb-2 mt-2 text-sm font-semibold text-gray-900 first:mt-0">{children}</h4>
  ),
  h3: ({ children }) => (
    <h4 className="mb-2 mt-2 text-sm font-semibold text-gray-900 first:mt-0">{children}</h4>
  ),
  hr: () => <hr className="my-3 border-gray-200" />,
  blockquote: ({ children }) => (
    <blockquote className="mb-2 border-l-4 border-gray-200 pl-3 text-gray-600">{children}</blockquote>
  ),
  code: ({ className, children, ...props }) => {
    const inline = !className;
    if (inline) {
      return (
        <code
          className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[0.85em] text-gray-800"
          {...props}
        >
          {children}
        </code>
      );
    }
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="mb-2 overflow-x-auto rounded-lg bg-gray-900 p-3 font-mono text-xs leading-relaxed text-gray-100">
      {children}
    </pre>
  ),
  a: ({ href, children }) => (
    <a href={href} className="font-medium text-blue-600 underline-offset-2 hover:underline" target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
};

interface MessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  sql?: string | null;
  rowCount?: number;
}

export function MessageBubble({ role, content, sql, rowCount }: MessageBubbleProps) {
  const [sqlOpen, setSqlOpen] = useState(false);

  if (role === "user") {
    return (
      <div className="flex justify-end gap-2">
        <div className="max-w-[85%] rounded-2xl bg-gray-900 px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm">
          {content}
        </div>
        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-gray-500">
          <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-900 text-sm font-semibold text-white">
        D
      </div>
      <div className="min-w-0 max-w-[90%] flex-1">
        <div className="mb-1 flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-semibold text-gray-900">Dodge AI</span>
          <span className="text-xs text-gray-500">Graph Agent</span>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 text-sm leading-relaxed text-gray-800 shadow-sm">
          <div className="min-w-0 break-words [&:first-child]:mt-0">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={agentMarkdownComponents}>
              {content}
            </ReactMarkdown>
          </div>
          {typeof rowCount === "number" && sql && (
            <p className="mt-3 text-xs text-gray-500">Based on {rowCount} records</p>
          )}
          {sql ? (
            <div className="mt-3 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setSqlOpen(!sqlOpen)}
                className="text-xs font-medium text-gray-600 hover:text-gray-900"
              >
                {sqlOpen ? "▼ Hide SQL" : "▶ Show SQL"}
              </button>
              {sqlOpen && (
                <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-gray-50 p-3 font-mono text-[11px] leading-snug text-gray-700">
                  {sql}
                </pre>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
