"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChatPanel } from "@/components/ChatPanel";
import { GraphCanvas } from "@/components/GraphCanvas";

const CHAT_WIDTH_MIN = 280;
const CHAT_WIDTH_MAX = 700;

export default function HomePage() {
  const [highlightNodeIds, setHighlightNodeIds] = useState<string[]>([]);
  const [chatWidth, setChatWidth] = useState(380);
  const [isLg, setIsLg] = useState(false);
  const isResizing = useRef(false);

  const onHighlightNodes = useCallback((ids: string[]) => {
    setHighlightNodeIds(ids);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setIsLg(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const onResizeHandleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const w = window.innerWidth - ev.clientX;
      setChatWidth(Math.min(CHAT_WIDTH_MAX, Math.max(CHAT_WIDTH_MIN, w)));
    };

    const onUp = () => {
      isResizing.current = false;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#F8F9FA]">
      <header className="flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-4 py-3">
        <svg
          className="h-5 w-5 text-gray-500"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"
          />
        </svg>
        <nav className="text-sm">
          <span className="text-gray-400">Mapping / </span>
          <span className="font-semibold text-gray-900">Order to Cash</span>
        </nav>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-4 lg:flex-[1.86] lg:p-5">
          <GraphCanvas highlightNodeIds={highlightNodeIds} />
        </main>
        {isLg ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat panel"
            onMouseDown={onResizeHandleMouseDown}
            className="w-1 shrink-0 cursor-col-resize self-stretch border-l border-r border-transparent bg-gray-200/80 hover:bg-blue-300/60 active:bg-blue-400/70"
          />
        ) : null}
        <ChatPanel
          onHighlightNodes={onHighlightNodes}
          widthPx={isLg ? chatWidth : undefined}
        />
      </div>
    </div>
  );
}
