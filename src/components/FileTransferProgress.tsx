import { formatBytes } from "../lib/formatUtils";

interface FileTransferProgressProps {
  label: string;
  progress: number; // 0–100
  speed?: string;
  isActive: boolean;
}

/**
 * Presentational progress bar used for both send and receive transfers.
 */
export function FileTransferProgress({
  label,
  progress,
  speed,
  isActive,
}: FileTransferProgressProps) {
  if (!isActive && progress === 0) return null;

  const clamped = Math.max(0, Math.min(100, progress));

  return (
    <div className="w-full space-y-1.5" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="truncate text-neutral-700">{label}</span>
        <span className="shrink-0 tabular-nums text-neutral-500">
          {clamped.toFixed(0)}%
          {speed ? ` · ${speed}` : ""}
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-neutral-200"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="h-full rounded-full bg-neutral-900 transition-[width] duration-300 ease-out"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

/** Helper kept for callers that still want byte formatting */
export { formatBytes };
