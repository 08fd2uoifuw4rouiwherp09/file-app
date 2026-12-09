import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import type { DataConnection } from "peerjs";
import { getIceServers } from "./lib/turn";
import type { PeerStatus, ConnStatus, RouteInfo, LogEntry } from "./types/peer";
import type { ReceivedFile } from "./types/transfer";
import type { AuthPhase } from "./types/authentication";
import type { RTCIceServer } from "./types/ice";
import {
  type SessionContext,
  createEmptyReceiving,
} from "./app/sessionContext";
import { createPeer, connectToPeer, refreshIceServers } from "./app/peerSession";
import { startAuthentication, confirmMatch, rejectMatch } from "./app/authSession";
import { handleIncoming, sendFile } from "./app/transferSession";
import { closeConnection, deleteReceivedFile } from "./app/sessionHelpers";
import { extractPeerId } from "./lib/peerUtils";
import { Html5Qrcode } from "html5-qrcode";
import { AppView } from "./views/AppView";

export default function App() {
  const [myId, setMyId] = useState("");
  const [remoteId, setRemoteId] = useState("");
  const [, setPeerStatus] = useState<PeerStatus>("connecting");
  const [, setPeerStatusText] = useState("Connecting…");
  const [connStatus, setConnStatus] = useState<ConnStatus>(null);
  const [connStatusText, setConnStatusText] = useState("");
  const [connErrorDetail, setConnErrorDetail] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [, setLogs] = useState<LogEntry[]>([]);
  const [sendProgress, setSendProgress] = useState(0);
  const [sendLabel, setSendLabel] = useState("");
  const [recvProgress, setRecvProgress] = useState(0);
  const [recvLabel, setRecvLabel] = useState("");
  const [isReceiving, setIsReceiving] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [receivedFiles, setReceivedFiles] = useState<ReceivedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [verificationCode, setVerificationCode] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [localConfirmed, setLocalConfirmed] = useState(false);
  const [remoteConfirmed, setRemoteConfirmed] = useState(false);
  const [authPhase, setAuthPhase] = useState<AuthPhase>("idle");
  const [showScanner, setShowScanner] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [isRelay, setIsRelay] = useState(false);
  const [relayForced, setRelayForced] = useState(false);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [sendSpeed, setSendSpeed] = useState("");
  const [recvSpeed, setRecvSpeed] = useState("");
  const [turnLoadError, setTurnLoadError] = useState<string | null>(null);
  const [fileSizeWarning, setFileSizeWarning] = useState<string | null>(null);

  const peerRef = useRef<import("peerjs").default | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const abortRef = useRef(false);
  const receivingRef = useRef(createEmptyReceiving());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSendProgress = useRef(0);
  const lastRecvProgress = useRef(0);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const receivedUrlsRef = useRef(new Set<string>());
  const connectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handshakeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const compareTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routePollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([]);
  const isSendingRef = useRef(false);
  const isReceivingRef = useRef(false);
  const sendSpeedSamples = useRef<{ t: number; bytes: number }[]>([]);
  const recvSpeedSamples = useRef<{ t: number; bytes: number }[]>([]);
  const sendBytesRef = useRef(0);
  const recvBytesRef = useRef(0);
  const myNonceRef = useRef<string | null>(null);
  const myCommitHashRef = useRef<string | null>(null);
  const remoteCommitHashRef = useRef<string | null>(null);
  const remoteNonceRef = useRef<string | null>(null);
  const localConfirmedRef = useRef(false);
  const remoteConfirmedRef = useRef(false);
  const isOutgoingRef = useRef(false);
  const isVerifiedRef = useRef(false);
  const relayForcedRef = useRef(false);
  const authPhaseRef = useRef<AuthPhase>("idle");
  const fpInitiatorRef = useRef<string | null>(null);
  const fpResponderRef = useRef<string | null>(null);
  const isRelayRef = useRef(false);

  useEffect(() => {
    isVerifiedRef.current = isVerified;
  }, [isVerified]);
  useEffect(() => {
    relayForcedRef.current = relayForced;
  }, [relayForced]);
  useEffect(() => {
    isRelayRef.current = isRelay;
  }, [isRelay]);
  useEffect(() => {
    isSendingRef.current = isSending;
  }, [isSending]);
  useEffect(() => {
    isReceivingRef.current = isReceiving;
  }, [isReceiving]);

  const ctxRef = useRef<SessionContext | null>(null);

  const log = useCallback((msg: string) => {
    const time = new Date().toLocaleTimeString();
    setLogs((prev) => [{ time, msg }, ...prev].slice(0, 50));
  }, []);

  const ctx: SessionContext = useMemo(() => {
    const c: SessionContext = {
      setMyId,
      setRemoteId,
      setPeerStatus,
      setPeerStatusText,
      setConnStatus,
      setConnStatusText,
      setConnErrorDetail,
      setSelectedFile,
      setLogs,
      setSendProgress,
      setSendLabel,
      setRecvProgress,
      setRecvLabel,
      setIsReceiving,
      setIsSending,
      setReceivedFiles,
      setVerificationCode,
      setIsVerified,
      setLocalConfirmed,
      setRemoteConfirmed,
      setAuthPhase,
      setIsRelay,
      setRelayForced,
      setRouteInfo,
      setSendSpeed,
      setRecvSpeed,
      setTurnLoadError,
      setFileSizeWarning,
      peerRef,
      connRef,
      abortRef,
      receivingRef,
      fileInputRef,
      lastSendProgress,
      lastRecvProgress,
      receivedUrlsRef,
      connectTimeoutRef,
      handshakeTimeoutRef,
      compareTimeoutRef,
      routePollRef,
      iceServersRef,
      isSendingRef,
      isReceivingRef,
      sendSpeedSamples,
      recvSpeedSamples,
      sendBytesRef,
      recvBytesRef,
      myNonceRef,
      myCommitHashRef,
      remoteCommitHashRef,
      remoteNonceRef,
      localConfirmedRef,
      remoteConfirmedRef,
      isOutgoingRef,
      isVerifiedRef,
      relayForcedRef,
      authPhaseRef,
      fpInitiatorRef,
      fpResponderRef,
      isRelayRef,
      log,
      handleIncoming: (data) => handleIncoming(c, data),
      startAuthentication: (conn) => startAuthentication(c, conn),
      handleConnect: async (id) => {
        const target = (id || remoteId).trim();
        if (target) await connectToPeer(c, target);
      },
    };
    ctxRef.current = c;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log, remoteId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const servers = await getIceServers();
        if (cancelled) return;
        iceServersRef.current = servers;
        setTurnLoadError(null);
      } catch (err) {
        console.error(err);
        if (cancelled) return;
        iceServersRef.current = [];
        setTurnLoadError(
          "Couldn't load relay (TURN) credentials. Direct connections still work, but devices on different networks may fail to connect."
        );
      }
      if (cancelled || !ctxRef.current) return;
      createPeer(ctxRef.current, false);
    })();

    return () => {
      cancelled = true;
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      if (connectTimeoutRef.current) clearTimeout(connectTimeoutRef.current);
      if (handshakeTimeoutRef.current) clearTimeout(handshakeTimeoutRef.current);
      if (compareTimeoutRef.current) clearTimeout(compareTimeoutRef.current);
      if (routePollRef.current) clearInterval(routePollRef.current);
      receivedUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      receivedUrlsRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!myId) return;
    const params = new URLSearchParams(window.location.search);
    const target =
      params.get("c") || params.get("connect") || params.get("peer");
    if (target && target !== myId && /^[A-Za-z0-9_-]{10,}$/.test(target)) {
      const clean = new URL(window.location.href);
      clean.searchParams.delete("c");
      clean.searchParams.delete("connect");
      clean.searchParams.delete("peer");
      window.history.replaceState(
        {},
        "",
        clean.pathname + clean.search + clean.hash
      );
      setRemoteId(target);
      const t = setTimeout(() => {
        if (ctxRef.current) void connectToPeer(ctxRef.current, target);
      }, 300);
      return () => clearTimeout(t);
    }
  }, [myId]);

  const startScanner = () => {
    setScannerError(null);
    setShowScanner(true);
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode("qr-reader");
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            const id = extractPeerId(decodedText);
            if (id && id.length > 10) {
              void stopScanner();
              setRemoteId(id);
              if (ctxRef.current) void connectToPeer(ctxRef.current, id);
            }
          },
          () => {}
        );
      } catch (err: unknown) {
        console.error(err);
        const message =
          err instanceof Error ? err.message : "Camera access denied";
        setScannerError(message);
        setShowScanner(false);
      }
    }, 100);
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        /* ignore */
      }
      scannerRef.current = null;
    }
    setShowScanner(false);
  };

  return (
    <AppView
      myId={myId}
      remoteId={remoteId}
      setRemoteId={setRemoteId}
      connStatus={connStatus}
      connStatusText={connStatusText}
      connErrorDetail={connErrorDetail}
      selectedFile={selectedFile}
      setSelectedFile={setSelectedFile}
      sendProgress={sendProgress}
      sendLabel={sendLabel}
      recvProgress={recvProgress}
      recvLabel={recvLabel}
      isReceiving={isReceiving}
      isSending={isSending}
      receivedFiles={receivedFiles}
      isDragging={isDragging}
      setIsDragging={setIsDragging}
      verificationCode={verificationCode}
      isVerified={isVerified}
      localConfirmed={localConfirmed}
      remoteConfirmed={remoteConfirmed}
      authPhase={authPhase}
      showScanner={showScanner}
      scannerError={scannerError}
      isRelay={isRelay}
      routeInfo={routeInfo}
      sendSpeed={sendSpeed}
      recvSpeed={recvSpeed}
      turnLoadError={turnLoadError}
      fileSizeWarning={fileSizeWarning}
      fileInputRef={fileInputRef}
      onConnect={(id) => {
        if (ctxRef.current) void connectToPeer(ctxRef.current, id || remoteId);
      }}
      onConfirm={() => {
        if (ctxRef.current) confirmMatch(ctxRef.current);
      }}
      onReject={() => {
        if (ctxRef.current) rejectMatch(ctxRef.current);
      }}
      onSend={() => {
        if (ctxRef.current && selectedFile)
          void sendFile(ctxRef.current, selectedFile);
      }}
      onClose={() => {
        if (ctxRef.current) closeConnection(ctxRef.current);
      }}
      onDeleteFile={(id) => {
        if (ctxRef.current) deleteReceivedFile(ctxRef.current, id);
      }}
      onStartScanner={startScanner}
      onStopScanner={() => void stopScanner()}
      onDismissError={() => {
        setConnStatus(null);
        setConnStatusText("");
        setConnErrorDetail(null);
      }}
    />
  );
}
