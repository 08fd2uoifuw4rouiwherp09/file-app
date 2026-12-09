import type { RefObject, DragEvent, KeyboardEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { buildJoinUrl, extractPeerId } from "../lib/peerUtils";
import { formatBytes } from "../lib/formatUtils";
import type { ConnStatus, RouteInfo } from "../types/peer";
import type { ReceivedFile } from "../types/transfer";
import type { AuthPhase } from "../types/authentication";
import { ConnectionStatus } from "../components/ConnectionStatus";
import { VerificationPanel } from "../components/VerificationPanel";
import { FileTransferProgress } from "../components/FileTransferProgress";
import { ReceivedFiles } from "../components/ReceivedFiles";
import { QRScanner } from "../components/QRScanner";

export interface AppViewProps {
  myId: string;
  remoteId: string;
  setRemoteId: (id: string) => void;
  connStatus: ConnStatus;
  connStatusText: string;
  connErrorDetail: string | null;
  selectedFile: File | null;
  setSelectedFile: (f: File | null) => void;
  sendProgress: number;
  sendLabel: string;
  recvProgress: number;
  recvLabel: string;
  isReceiving: boolean;
  isSending: boolean;
  receivedFiles: ReceivedFile[];
  isDragging: boolean;
  setIsDragging: (v: boolean) => void;
  verificationCode: string | null;
  isVerified: boolean;
  localConfirmed: boolean;
  remoteConfirmed: boolean;
  authPhase: AuthPhase;
  showScanner: boolean;
  scannerError: string | null;
  isRelay: boolean;
  routeInfo: RouteInfo | null;
  sendSpeed: string;
  recvSpeed: string;
  turnLoadError: string | null;
  fileSizeWarning: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onConnect: (id?: string) => void;
  onConfirm: () => void;
  onReject: () => void;
  onSend: () => void;
  onClose: () => void;
  onDeleteFile: (id: string) => void;
  onStartScanner: () => void;
  onStopScanner: () => void;
  onDismissError: () => void;
}

export function AppView(props: AppViewProps) {
  const {
    myId, remoteId, setRemoteId, connStatus, connStatusText, connErrorDetail,
    selectedFile, setSelectedFile, sendProgress, sendLabel, recvProgress, recvLabel,
    isReceiving, isSending, receivedFiles, isDragging, setIsDragging,
    verificationCode, isVerified, localConfirmed, remoteConfirmed, authPhase,
    showScanner, scannerError, isRelay, routeInfo, sendSpeed, recvSpeed,
    turnLoadError, fileSizeWarning, fileInputRef,
    onConnect, onConfirm, onReject, onSend, onClose, onDeleteFile,
    onStartScanner, onStopScanner, onDismissError,
  } = props;

  const showHome =
    authPhase !== "compare" &&
    authPhase !== "success" &&
    authPhase !== "verified" &&
    !isReceiving &&
    receivedFiles.length === 0 &&
    connStatus !== "connected" &&
    connStatus !== "connecting";

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) setSelectedFile(f);
  };

  return (
    <div className="min-h-screen bg-[#fafafa] font-sans antialiased text-neutral-900 selection:bg-neutral-200">
      <style>{`
        @keyframes verify-digit-bounce {
          0% { transform: scale(1); }
          40% { transform: scale(1.06); }
          70% { transform: scale(0.98); }
          100% { transform: scale(1.02); }
        }
        @keyframes verify-check-pop {
          0% { transform: scale(0.6); opacity: 0; }
          50% { transform: scale(1.12); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes verify-checkmark-draw {
          0% { stroke-dashoffset: 24; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes verify-fade-in {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div className="mx-auto flex min-h-screen max-w-md flex-col px-5 py-12">
        {showHome && (
          <div className="flex flex-1 flex-col items-center justify-center gap-10">
            <header className="text-center">
              <h1 className="text-3xl font-semibold tracking-tight text-neutral-900">
                Drop
              </h1>
              <p className="mt-1.5 text-sm text-neutral-500">
                Peer-to-peer file transfer
              </p>
            </header>

            {turnLoadError && (
              <div className="w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
                <p className="text-[13px] leading-relaxed text-amber-900">
                  {turnLoadError}
                </p>
              </div>
            )}

            {!showScanner && (
              <div className="flex flex-col items-center gap-4">
                {myId ? (
                  <>
                    <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
                      <QRCodeSVG
                        value={buildJoinUrl(myId)}
                        size={200}
                        level="M"
                        bgColor="#ffffff"
                        fgColor="#0a0a0a"
                        marginSize={1}
                      />
                    </div>
                    <p className="text-sm text-neutral-500">
                      Scan with any camera to open &amp; join
                    </p>
                    <p className="max-w-[220px] break-all text-center font-mono text-[11px] leading-relaxed text-neutral-400">
                      {myId}
                    </p>
                  </>
                ) : (
                  <div className="flex h-[232px] w-[232px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-neutral-200 bg-white text-neutral-400">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-neutral-200 border-t-neutral-800" />
                    <p className="text-sm">Starting…</p>
                  </div>
                )}
              </div>
            )}

            <div className="flex w-full flex-col items-center gap-3">
              <QRScanner
                showScanner={showScanner}
                scannerError={scannerError}
                myId={myId}
                onStart={onStartScanner}
                onStop={onStopScanner}
              />

              <div className="flex w-full items-center gap-3">
                <div className="h-px flex-1 bg-neutral-200" />
                <span className="text-xs text-neutral-400">or</span>
                <div className="h-px flex-1 bg-neutral-200" />
              </div>

              <div className="flex w-full gap-2">
                <input
                  type="text"
                  value={remoteId}
                  onChange={(e) => setRemoteId(e.target.value)}
                  onKeyDown={(e: KeyboardEvent) => {
                    if (e.key === "Enter") onConnect();
                  }}
                  placeholder="Enter peer ID"
                  className="h-12 flex-1 rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-400"
                  aria-label="Peer ID"
                />
                <button
                  type="button"
                  onClick={() => onConnect()}
                  disabled={!myId || !remoteId.trim()}
                  className="h-12 shrink-0 rounded-xl bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40"
                >
                  Connect
                </button>
              </div>
            </div>
          </div>
        )}

        {!showHome && (
          <div className="flex flex-1 flex-col gap-6">
            <header className="flex items-center justify-between">
              <h1 className="text-xl font-semibold text-neutral-900">Drop</h1>
              {connStatus && (
                <button
                  type="button"
                  onClick={onClose}
                  className="text-sm text-neutral-500 hover:text-neutral-800"
                >
                  Disconnect
                </button>
              )}
            </header>

            <ConnectionStatus
              connStatus={connStatus}
              connStatusText={connStatusText}
              connErrorDetail={connErrorDetail}
              routeInfo={routeInfo}
              isRelay={isRelay}
              isVerified={isVerified}
            />

            {connErrorDetail && (
              <button
                type="button"
                onClick={onDismissError}
                className="text-xs text-neutral-400 underline"
              >
                Dismiss
              </button>
            )}

            <VerificationPanel
              verificationCode={verificationCode}
              localConfirmed={localConfirmed}
              remoteConfirmed={remoteConfirmed}
              authPhase={authPhase}
              onConfirm={onConfirm}
              onReject={onReject}
            />

            {isVerified && authPhase === "verified" && (
              <div className="space-y-4">
                <div
                  role="button"
                  tabIndex={0}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={onDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex min-h-[100px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-5 ${
                    isDragging
                      ? "border-neutral-800 bg-neutral-100"
                      : "border-neutral-200 bg-white"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      setSelectedFile(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                  {selectedFile ? (
                    <>
                      <p className="truncate text-sm font-medium">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {formatBytes(selectedFile.size)}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-neutral-500">
                      Drop a file or click to browse
                    </p>
                  )}
                </div>

                {fileSizeWarning && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900" role="alert">
                    {fileSizeWarning}
                  </p>
                )}

                <button
                  type="button"
                  onClick={onSend}
                  disabled={!selectedFile || isSending || isReceiving}
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-neutral-900 text-[15px] font-medium text-white disabled:opacity-40"
                >
                  {isSending ? "Sending…" : "Send file"}
                </button>

                <FileTransferProgress
                  label={sendLabel || "Sending"}
                  progress={sendProgress}
                  speed={sendSpeed}
                  isActive={isSending || sendProgress > 0}
                />
                <FileTransferProgress
                  label={recvLabel || "Receiving"}
                  progress={recvProgress}
                  speed={recvSpeed}
                  isActive={isReceiving || recvProgress > 0}
                />

                <ReceivedFiles
                  files={receivedFiles}
                  onClear={() =>
                    receivedFiles.forEach((f) => onDeleteFile(f.id))
                  }
                />
              </div>
            )}

            {connStatus === "connecting" && (
              <p className="text-center text-sm text-neutral-500">
                Establishing connection…
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
