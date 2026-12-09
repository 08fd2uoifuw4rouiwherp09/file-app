import { type DragEvent, type KeyboardEvent, useRef } from "react";
import { formatBytes } from "../lib/formatUtils";

interface FileDropZoneProps {
  selectedFile: File | null;
  isDragging: boolean;
  isSending: boolean;
  isReceiving: boolean;
  isVerified: boolean;
  fileSizeWarning: string | null;
  disabled?: boolean;
  onFileSelect: (file: File | null) => void;
  onSend: () => void;
  onDragStateChange: (dragging: boolean) => void;
}

export function FileDropZone({
  selectedFile,
  isDragging,
  isSending,
  isReceiving,
  isVerified,
  fileSizeWarning,
  disabled = false,
  onFileSelect,
  onSend,
  onDragStateChange,
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = isSending || isReceiving || !isVerified || disabled;

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    onDragStateChange(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelect(file);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!busy) inputRef.current?.click();
    }
  };

  return (
    <div className="w-full space-y-3">
      <div
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-label="Choose a file to send, or drop a file here"
        aria-disabled={busy}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) onDragStateChange(true);
        }}
        onDragLeave={() => onDragStateChange(false)}
        onDrop={handleDrop}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={handleKeyDown}
        className={`flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 ${
          isDragging
            ? "border-neutral-800 bg-neutral-100"
            : "border-neutral-200 bg-white hover:border-neutral-300"
        } ${busy ? "cursor-not-allowed opacity-50" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            onFileSelect(f);
            e.target.value = "";
          }}
        />
        {selectedFile ? (
          <>
            <p className="max-w-full truncate text-sm font-medium text-neutral-900">
              {selectedFile.name}
            </p>
            <p className="text-xs text-neutral-500">
              {formatBytes(selectedFile.size)}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-neutral-700">
              Drop a file here
            </p>
            <p className="text-xs text-neutral-400">or click to browse</p>
          </>
        )}
      </div>

      {fileSizeWarning && (
        <p
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900"
          role="alert"
        >
          {fileSizeWarning}
        </p>
      )}

      <button
        type="button"
        onClick={onSend}
        disabled={!selectedFile || busy}
        className="flex h-12 w-full items-center justify-center rounded-xl bg-neutral-900 text-[15px] font-medium text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
      >
        {isSending ? "Sending…" : "Send file"}
      </button>
    </div>
  );
}
