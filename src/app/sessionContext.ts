import type { MutableRefObject, Dispatch, SetStateAction } from "react";
import type Peer from "peerjs";
import type { DataConnection } from "peerjs";
import type { PeerStatus, ConnStatus, RouteInfo, LogEntry } from "../types/peer";
import type { ReceivingState, ReceivedFile } from "../types/transfer";
import type { AuthPhase } from "../types/authentication";
import type { RTCIceServer } from "../types/ice";

/**
 * Shared mutable session context passed to peer / auth / transfer modules.
 */
export interface SessionContext {
  setMyId: Dispatch<SetStateAction<string>>;
  setRemoteId: Dispatch<SetStateAction<string>>;
  setPeerStatus: Dispatch<SetStateAction<PeerStatus>>;
  setPeerStatusText: Dispatch<SetStateAction<string>>;
  setConnStatus: Dispatch<SetStateAction<ConnStatus>>;
  setConnStatusText: Dispatch<SetStateAction<string>>;
  setConnErrorDetail: Dispatch<SetStateAction<string | null>>;
  setSelectedFile: Dispatch<SetStateAction<File | null>>;
  setLogs: Dispatch<SetStateAction<LogEntry[]>>;
  setSendProgress: Dispatch<SetStateAction<number>>;
  setSendLabel: Dispatch<SetStateAction<string>>;
  setRecvProgress: Dispatch<SetStateAction<number>>;
  setRecvLabel: Dispatch<SetStateAction<string>>;
  setIsReceiving: Dispatch<SetStateAction<boolean>>;
  setIsSending: Dispatch<SetStateAction<boolean>>;
  setReceivedFiles: Dispatch<SetStateAction<ReceivedFile[]>>;
  setVerificationCode: Dispatch<SetStateAction<string | null>>;
  setIsVerified: Dispatch<SetStateAction<boolean>>;
  setLocalConfirmed: Dispatch<SetStateAction<boolean>>;
  setRemoteConfirmed: Dispatch<SetStateAction<boolean>>;
  setAuthPhase: Dispatch<SetStateAction<AuthPhase>>;
  setIsRelay: Dispatch<SetStateAction<boolean>>;
  setRelayForced: Dispatch<SetStateAction<boolean>>;
  setRouteInfo: Dispatch<SetStateAction<RouteInfo | null>>;
  setSendSpeed: Dispatch<SetStateAction<string>>;
  setRecvSpeed: Dispatch<SetStateAction<string>>;
  setTurnLoadError: Dispatch<SetStateAction<string | null>>;
  setFileSizeWarning: Dispatch<SetStateAction<string | null>>;

  peerRef: MutableRefObject<Peer | null>;
  connRef: MutableRefObject<DataConnection | null>;
  abortRef: MutableRefObject<boolean>;
  receivingRef: MutableRefObject<ReceivingState>;
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  lastSendProgress: MutableRefObject<number>;
  lastRecvProgress: MutableRefObject<number>;
  receivedUrlsRef: MutableRefObject<Set<string>>;
  connectTimeoutRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  handshakeTimeoutRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  compareTimeoutRef: MutableRefObject<ReturnType<typeof setTimeout> | null>;
  routePollRef: MutableRefObject<ReturnType<typeof setInterval> | null>;
  iceServersRef: MutableRefObject<RTCIceServer[]>;
  isSendingRef: MutableRefObject<boolean>;
  isReceivingRef: MutableRefObject<boolean>;
  sendSpeedSamples: MutableRefObject<{ t: number; bytes: number }[]>;
  recvSpeedSamples: MutableRefObject<{ t: number; bytes: number }[]>;
  sendBytesRef: MutableRefObject<number>;
  recvBytesRef: MutableRefObject<number>;
  myNonceRef: MutableRefObject<string | null>;
  myCommitHashRef: MutableRefObject<string | null>;
  remoteCommitHashRef: MutableRefObject<string | null>;
  remoteNonceRef: MutableRefObject<string | null>;
  localConfirmedRef: MutableRefObject<boolean>;
  remoteConfirmedRef: MutableRefObject<boolean>;
  isOutgoingRef: MutableRefObject<boolean>;
  isVerifiedRef: MutableRefObject<boolean>;
  relayForcedRef: MutableRefObject<boolean>;
  authPhaseRef: MutableRefObject<AuthPhase>;
  fpInitiatorRef: MutableRefObject<string | null>;
  fpResponderRef: MutableRefObject<string | null>;
  isRelayRef: MutableRefObject<boolean>;

  log: (msg: string) => void;
  handleIncoming: (data: unknown) => void;
  startAuthentication: (c: DataConnection) => Promise<void>;
  handleConnect: (id?: string) => Promise<void>;
}

export function createEmptyReceiving(): ReceivingState {
  return {
    name: null,
    size: 0,
    type: "",
    groupChunks: [],
    currentGroup: [],
    currentGroupSize: 0,
    received: 0,
  };
}
