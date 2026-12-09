/** Peer connection status */
export type PeerStatus = "connecting" | "connected" | "error";

/** Data connection status */
export type ConnStatus = "connecting" | "connected" | "error" | null;

/** Classification of the selected ICE candidate pair route */
export type RouteKind = "direct-lan" | "direct-nat" | "relay" | "unknown";

/** Route metadata derived from WebRTC getStats (never includes IP addresses) */
export interface RouteInfo {
  kind: RouteKind;
  localType: string;
  remoteType: string;
  protocol: string;
  relayProtocol: string | null;
  rttMs: number | null;
}

/** Simple log entry for the diagnostic log panel */
export interface LogEntry {
  time: string;
  msg: string;
}
