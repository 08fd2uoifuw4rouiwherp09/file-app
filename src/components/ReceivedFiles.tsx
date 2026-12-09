import { formatBytes } from "../lib/formatUtils";
import type { ReceivedFile } from "../types/transfer";

interface ReceivedFilesProps {
  files: ReceivedFile[];
  onClear?: () => void;
}

export function ReceivedFiles({ files, onClear }: ReceivedFilesProps) {
  if (files.length === 0) return null;

  return (
    <div className="w-full space-y-3" aria-label="Received files">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-700">Received</h2>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-neutral-400 hover:text-neutral-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
          >
            Clear
          </button>
        )}
      </div>
      <ul className="space-y-2">
        {files.map((f) => (
          <li
            key={f.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900">
                {f.name}
              </p>
              <p className="text-xs text-neutral-500">{formatBytes(f.size)}</p>
            </div>
            <a
              href={f.url}
              download={f.name}
              className="shrink-0 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
            >
              Save
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
