/**
 * URL-safe base64 alphabet (no padding).
 * PeerJS allows alphanumeric + - _ in the middle of the ID.
 */
export function generatePeerId(): string {
  const bytes = new Uint8Array(16); // 128 bits
  crypto.getRandomValues(bytes);
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let id = "";
  for (let i = 0; i < bytes.length; i++) {
    id += alphabet[bytes[i]! % 64];
  }
  const alnum =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  if (!/^[A-Za-z0-9]/.test(id[0]!)) {
    id = alnum[bytes[0]! % 62]! + id.slice(1);
  }
  if (!/[A-Za-z0-9]$/.test(id[id.length - 1]!)) {
    id = id.slice(0, -1) + alnum[bytes[15]! % 62]!;
  }
  return id;
}

/** Build a shareable join URL that any camera app can open. */
export function buildJoinUrl(peerId: string): string {
  if (typeof window === "undefined") return peerId;
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("c", peerId);
  return url.toString();
}

/** Extract a peer ID from either a plain ID or a full join URL. */
export function extractPeerId(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Already a plain peer ID (alphanumeric + - _)
  if (/^[A-Za-z0-9_-]{10,}$/.test(trimmed) && !trimmed.includes("://")) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const id =
      url.searchParams.get("c") ||
      url.searchParams.get("connect") ||
      url.searchParams.get("peer");
    if (id && /^[A-Za-z0-9_-]{10,}$/.test(id)) return id;
  } catch {
    // not a URL
  }
  return null;
}

/** Map PeerJS error types to user-facing messages */
export function getPeerErrorMessage(type: string): string {
  switch (type) {
    case "peer-unavailable":
      return "Peer not found. The ID may be wrong or the other device is offline.";
    case "network":
      return "Network error. Check your internet connection and try again.";
    case "server-error":
      return "Signaling server error. Please try again in a moment.";
    case "socket-error":
      return "Could not reach the signaling server. Check your connection.";
    case "socket-closed":
      return "Connection to the signaling server was closed unexpectedly.";
    case "disconnected":
      return "Disconnected from the signaling server. Reconnecting…";
    case "browser-incompatible":
      return "Your browser does not support WebRTC. Try Chrome, Firefox or Edge.";
    case "invalid-id":
      return "Invalid peer ID format.";
    case "unavailable-id":
      return "This peer ID is already in use.";
    case "ssl-unavailable":
      return "Secure connection (SSL) is required but unavailable.";
    default:
      return `Connection error: ${type}`;
  }
}
