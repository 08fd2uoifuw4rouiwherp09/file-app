interface VerificationPanelProps {
  verificationCode: string | null;
  localConfirmed: boolean;
  remoteConfirmed: boolean;
  authPhase: string;
  onConfirm: () => void;
  onReject: () => void;
}

export function VerificationPanel({
  verificationCode,
  localConfirmed,
  remoteConfirmed,
  authPhase,
  onConfirm,
  onReject,
}: VerificationPanelProps) {
  if (authPhase === "verified" || authPhase === "success") {
    return (
      <div
        className="flex flex-col items-center gap-3 py-6"
        role="status"
        aria-live="polite"
      >
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100"
          style={{ animation: "verify-check-pop 0.4s ease-out both" }}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#059669"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path
              d="M5 13l4 4L19 7"
              style={{
                strokeDasharray: 24,
                strokeDashoffset: 0,
                animation: "verify-checkmark-draw 0.35s ease-out 0.15s both",
              }}
            />
          </svg>
        </div>
        <p className="text-sm font-medium text-emerald-800">Verified</p>
      </div>
    );
  }

  if (authPhase !== "compare" || !verificationCode) return null;

  const digits = verificationCode.split("");

  return (
    <div
      className="flex w-full flex-col items-center gap-6 py-4"
      style={{ animation: "verify-fade-in 0.35s ease-out both" }}
      role="dialog"
      aria-labelledby="verify-title"
      aria-describedby="verify-desc"
    >
      <div className="text-center">
        <h2 id="verify-title" className="text-lg font-semibold text-neutral-900">
          Compare codes
        </h2>
        <p id="verify-desc" className="mt-1 text-sm text-neutral-500">
          Both devices must show the same code. Confirm only if they match.
        </p>
      </div>

      <div
        className="flex gap-2"
        aria-label={`Verification code ${verificationCode}`}
      >
        {digits.map((d, i) => (
          <span
            key={i}
            className="flex h-12 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-xl font-semibold tabular-nums text-neutral-900 shadow-sm"
            style={{
              animation: `verify-digit-bounce 0.45s ease-out ${i * 0.04}s both`,
            }}
          >
            {d}
          </span>
        ))}
      </div>

      <div className="flex w-full flex-col gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={localConfirmed}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-neutral-900 text-[15px] font-medium text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        >
          {localConfirmed ? "Waiting for other device…" : "Codes match"}
        </button>
        <button
          type="button"
          onClick={onReject}
          className="flex h-11 w-full items-center justify-center rounded-xl border border-neutral-200 bg-white text-[14px] font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-400"
        >
          Codes do not match
        </button>
      </div>

      {(localConfirmed || remoteConfirmed) && (
        <p className="text-xs text-neutral-400" aria-live="polite">
          {localConfirmed && remoteConfirmed
            ? "Both confirmed"
            : localConfirmed
              ? "You confirmed — waiting for peer"
              : "Peer confirmed — waiting for you"}
        </p>
      )}
    </div>
  );
}
