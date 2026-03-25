"use client";

interface NodeInspectorProps {
  title: string;
  fields: Record<string, unknown>;
  connections: number;
  onClose: () => void;
}

const MAX_VISIBLE = 8;

export function NodeInspector({ title, fields, connections, onClose }: NodeInspectorProps) {
  const entries = Object.entries(fields).filter(([, v]) => v !== null && v !== undefined && String(v) !== "");
  const visible = entries.slice(0, MAX_VISIBLE);
  const hiddenCount = entries.length - visible.length;

  return (
    <div className="absolute left-1/2 top-20 z-30 w-[min(100%,380px)] -translate-x-1/2 px-4 sm:left-auto sm:right-6 sm:translate-x-0 sm:px-0">
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-lg">
        <div className="mb-4 flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="Close"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <dl className="space-y-2 text-sm">
          {visible.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
              <dt className="text-gray-500">{k}</dt>
              <dd className="text-right font-medium text-gray-900 break-all">{String(v)}</dd>
            </div>
          ))}
        </dl>
        {hiddenCount > 0 && (
          <p className="mt-3 text-xs italic text-gray-400">*Additional fields hidden for readability*</p>
        )}
        <p className="mt-4 border-t border-gray-100 pt-3 text-sm text-gray-600">
          Connections: <span className="font-semibold text-gray-900">{connections}</span>
        </p>
      </div>
    </div>
  );
}
