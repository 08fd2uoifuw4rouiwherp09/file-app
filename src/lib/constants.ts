/** Chunk size for file transfer (512 KiB). Balances latency and throughput. */
export const CHUNK_SIZE = 512 * 1024;

/** High-water mark for DataChannel backpressure (2 MiB). */
export const HIGH_WATER = 2 * 1024 * 1024;

/** Maximum allowed file size for direct transfers (100 MiB). */
export const MAX_FILE_SIZE = 100 * 1024 * 1024;

/**
 * Maximum allowed file size when using TURN relay (5 MiB).
 * Protects the relay provider and both clients from long expensive transfers.
 */
export const RELAY_MAX_FILE_SIZE = 5 * 1024 * 1024;

/** Group size for coalescing received chunks into Blobs (16 MiB). */
export const CHUNK_GROUP_SIZE = 16 * 1024 * 1024;

/** Throttle interval for progress UI updates (ms). */
export const PROGRESS_THROTTLE_MS = 400;

/** Timeout for establishing the data channel (ms). */
export const CONNECT_TIMEOUT_MS = 12_000;

/** Timeout for the authentication handshake (ms). */
export const HANDSHAKE_TIMEOUT_MS = 30_000;

/** Timeout for the human comparison / SAS step (ms). */
export const COMPARE_TIMEOUT_MS = 180_000; // 3 minutes

/** Interval for polling connection route via getStats (ms). */
export const ROUTE_POLL_MS = 1_000;

/** Sliding window length for transfer speed calculation (ms). */
export const SPEED_WINDOW_MS = 2_000;

/** Google public STUN servers used as fallback when TURN is unavailable. */
export const FALLBACK_STUN_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];
