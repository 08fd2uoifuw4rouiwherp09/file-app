import {
  CHUNK_SIZE,
  MAX_FILE_SIZE,
  RELAY_MAX_FILE_SIZE,
} from "../lib/constants";
import type { FileMeta, ReceivingState, ReceivedFile } from "../types/transfer";

/**
 * Pure file-transfer helpers — validation, limits, and state factories.
 * No React or PeerJS dependencies.
 */

export function createEmptyReceivingState(): ReceivingState {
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

/** Validate outgoing file against the active size limit. */
export function validateOutgoingFile(
  file: File,
  isRelay: boolean
): { ok: true } | { ok: false; reason: string } {
  if (!(file instanceof File) || file.size <= 0) {
    return { ok: false, reason: "Invalid file" };
  }
  const limit = isRelay ? RELAY_MAX_FILE_SIZE : MAX_FILE_SIZE;
  if (file.size > limit) {
    const label = isRelay ? "relay" : "direct";
    return {
      ok: false,
      reason: `File exceeds the ${label} limit of ${Math.round(limit / (1024 * 1024))} MB`,
    };
  }
  return { ok: true };
}

/** Validate incoming meta message. */
export function validateFileMeta(
  data: unknown,
  isRelay: boolean
): { ok: true; meta: FileMeta } | { ok: false; reason: string } {
  if (typeof data !== "object" || data === null) {
    return { ok: false, reason: "Meta is not an object" };
  }
  const obj = data as Record<string, unknown>;
  if (obj.type !== "meta") {
    return { ok: false, reason: "Not a meta message" };
  }
  if (typeof obj.name !== "string" || obj.name.length === 0 || obj.name.length > 512) {
    return { ok: false, reason: "Invalid file name" };
  }
  if (typeof obj.size !== "number" || !Number.isFinite(obj.size) || obj.size <= 0) {
    return { ok: false, reason: "Invalid file size" };
  }
  if (typeof obj.mime !== "string") {
    return { ok: false, reason: "Invalid MIME type" };
  }

  const limit = isRelay ? RELAY_MAX_FILE_SIZE : MAX_FILE_SIZE;
  if (obj.size > limit) {
    return {
      ok: false,
      reason: `Remote file exceeds the allowed ${Math.round(limit / (1024 * 1024))} MB limit`,
    };
  }

  // Reject path-like names
  if (obj.name.includes("..") || obj.name.includes("/") || obj.name.includes("\\")) {
    return { ok: false, reason: "Unsafe file name" };
  }

  return {
    ok: true,
    meta: {
      type: "meta",
      name: obj.name,
      size: obj.size,
      mime: obj.mime || "application/octet-stream",
    },
  };
}

/** Ensure a received chunk does not cause overshoot. */
export function canAcceptChunk(
  state: ReceivingState,
  chunkByteLength: number
): boolean {
  if (state.size <= 0) return false;
  if (chunkByteLength <= 0 || chunkByteLength > CHUNK_SIZE * 2) return false;
  return state.received + chunkByteLength <= state.size;
}

/** Build a ReceivedFile record from completed receiving state + object URL. */
export function buildReceivedFile(
  state: ReceivingState,
  objectUrl: string
): ReceivedFile {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: state.name ?? "unnamed",
    size: state.size,
    type: state.type || "application/octet-stream",
    url: objectUrl,
  };
}

export function isControlMessage(
  data: unknown
): data is { type: "done" | "abort" } {
  return (
    typeof data === "object" &&
    data !== null &&
    ((data as { type?: unknown }).type === "done" ||
      (data as { type?: unknown }).type === "abort")
  );
}

export function isBinaryChunk(data: unknown): data is ArrayBuffer | Uint8Array {
  return data instanceof ArrayBuffer || data instanceof Uint8Array;
}
