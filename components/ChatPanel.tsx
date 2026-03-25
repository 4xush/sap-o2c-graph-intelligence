"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageBubble } from "./MessageBubble";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sql?: string | null;
  rowCount?: number;
}

interface ChatPanelProps {
  onHighlightNodes: (ids: string[]) => void;
  /** Fixed width in px when sidebar layout (desktop). Omit for full-width stacked layout. */
  widthPx?: number;
}

export function ChatPanel({ onHighlightNodes, widthPx }: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi! I can help you analyze the **Order to Cash** process. Ask about sales orders, billing, deliveries, payments, products, or customers.",
    },
  ]);
  const [busy, setBusy] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streamingText, busy]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", content: text };
    setMessages((m) => [...m, userMsg].slice(-11));
    setBusy(true);
    setStreamingText("");

    const history = [...messages, userMsg]
      .filter((x) => x.id !== "welcome")
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    let metaSql: string | null = null;
    let metaRows = 0;
    let highlights: string[] = [];
    let full = "";

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });

      if (!res.ok || !res.body) {
        const errTxt = await res.text();
        setMessages((m) => [
          ...m,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: errTxt || "Chat request failed.",
          },
        ]);
        setBusy(false);
        return;
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: Record<string, unknown>;
          try {
            ev = JSON.parse(line) as Record<string, unknown>;
          } catch {
            continue;
          }
          const t = ev.type as string;
          if (t === "meta") {
            metaSql = (ev.sql as string) ?? null;
            metaRows = Number(ev.rowCount) || 0;
            highlights = Array.isArray(ev.highlightNodes) ? (ev.highlightNodes as string[]) : [];
            onHighlightNodes(highlights);
          } else if (t === "delta") {
            const chunk = String(ev.text || "");
            full += chunk;
            setStreamingText(full);
          } else if (t === "done") {
            full = String(ev.answer || full);
            metaSql = (ev.sql as string) ?? metaSql;
            metaRows = Number(ev.rowCount) || metaRows;
            highlights = Array.isArray(ev.highlightNodes) ? (ev.highlightNodes as string[]) : highlights;
            onHighlightNodes(highlights);
          } else if (t === "error") {
            full = String(ev.message || "Error");
          }
        }
      }

      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: full || "No response.",
          sql: metaSql,
          rowCount: metaRows,
        },
      ]);
      setStreamingText("");
    } catch (e) {
      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: e instanceof Error ? e.message : "Network error",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }, [busy, input, messages, onHighlightNodes]);

  return (
    <aside
      className={`flex min-h-0 flex-col overflow-hidden border-l border-gray-200 bg-white ${
        widthPx != null
          ? "w-full min-w-0 flex-none self-stretch lg:w-auto"
          : "w-full min-w-0 flex-1"
      }`}
      style={
        widthPx != null ? { width: widthPx, minWidth: 280, maxWidth: 700 } : undefined
      }
    >
      <div className="shrink-0 border-b border-gray-100 px-5 py-4">
        <h2 className="text-lg font-bold text-gray-900">Chat with Graph</h2>
        <p className="text-sm text-gray-500">Order to Cash</p>
      </div>

      <div
        ref={listRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4"
      >
        {messages.map((m) => (
          <MessageBubble
            key={m.id}
            role={m.role}
            content={m.content}
            sql={m.sql}
            rowCount={m.rowCount}
          />
        ))}
        {busy && streamingText && (
          <MessageBubble role="assistant" content={streamingText} sql={null} />
        )}
        {busy && !streamingText && (
          <div className="flex gap-2 pl-12 text-sm text-gray-500">
            <span className="inline-flex gap-1">
              <span className="animate-bounce">·</span>
              <span className="animate-bounce [animation-delay:0.15s]">·</span>
              <span className="animate-bounce [animation-delay:0.3s]">·</span>
            </span>
            Thinking…
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-gray-100 p-4">
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          {busy ? "Dodge AI is working…" : "Dodge AI is awaiting instructions"}
        </div>
        <div className="relative rounded-xl border border-gray-200 bg-white shadow-sm">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Analyze anything"
            rows={3}
            disabled={busy}
            className="w-full resize-none rounded-xl border-0 bg-transparent px-3 py-3 pr-20 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={busy || !input.trim()}
            className="absolute bottom-2 right-2 rounded-lg bg-gray-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            Send
          </button>
        </div>
      </div>
    </aside>
  );
}
