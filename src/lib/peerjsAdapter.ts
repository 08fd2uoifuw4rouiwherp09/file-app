import type { DataConnection } from "peerjs";

/**
 * PeerJS does not officially expose peerConnection / dataChannel on DataConnection.
 * These properties exist at runtime in the browser implementation we rely on.
 * This adapter isolates the unsafe access so the rest of the codebase stays typed.
 */

interface PeerJSDataConnectionInternals {
  peerConnection?: RTCPeerConnection;
  dataChannel?: RTCDataChannel;
}

function asInternals(conn: DataConnection): PeerJSDataConnectionInternals {
  return conn as unknown as PeerJSDataConnectionInternals;
}

/** Return the underlying RTCPeerConnection if present, otherwise null. */
export function getPeerConnection(
  conn: DataConnection
): RTCPeerConnection | null {
  const pc = asInternals(conn).peerConnection;
  return pc instanceof RTCPeerConnection ? pc : null;
}

/** Return the underlying RTCDataChannel if present, otherwise null. */
export function getDataChannel(
  conn: DataConnection
): RTCDataChannel | null {
  const dc = asInternals(conn).dataChannel;
  return dc instanceof RTCDataChannel ? dc : null;
}
