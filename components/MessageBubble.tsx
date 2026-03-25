"use client";

import { useState, type ReactNode } from "react";

function renderBold(text: string): ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  if (parts.length === 1) return text;
  const out: ReactNode[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) {
      out.push(
        <strong key={i} className="font-semibold text-gray-900">
          {parts[i]}
        </strong>
      );
    } else if (parts[i]) {
      out.push(<span key={i}>{parts[i]}</span>);
    }
  }
  return <>{out}</>;
}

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
          <div className="whitespace-pre-wrap">{renderBold(content)}</div>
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
