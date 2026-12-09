interface QRScannerProps {
  showScanner: boolean;
  scannerError: string | null;
  myId: string;
  onStart: () => void;
  onStop: () => void;
}

export function QRScanner({
  showScanner,
  scannerError,
  myId,
  onStart,
  onStop,
}: QRScannerProps) {
  if (showScanner) {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <div
          id="qr-reader"
          className="w-full overflow-hidden rounded-2xl border border-neutral-200 bg-black"
          style={{ minHeight: 240 }}
          role="region"
          aria-label="QR code scanner"
        />
        {scannerError && (
          <p className="text-sm text-red-600" role="alert">
            {scannerError}
          </p>
        )}
        <button
          type="button"
          onClick={onStop}
          className="flex h-11 w-full items-center justify-center rounded-xl border border-neutral-200 bg-white text-[14px] font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onStart}
      disabled={!myId}
      className="flex h-12 w-full items-center justify-center rounded-xl bg-neutral-900 text-[15px] font-medium text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
    >
      Enable Camera
    </button>
  );
}
