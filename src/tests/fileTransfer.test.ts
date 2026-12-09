import { describe, it, expect } from "vitest";
import {
  validateOutgoingFile,
  validateFileMeta,
  canAcceptChunk,
  createEmptyReceivingState,
  isControlMessage,
  isBinaryChunk,
} from "../services/fileTransferService";
import { MAX_FILE_SIZE, RELAY_MAX_FILE_SIZE, CHUNK_SIZE } from "../lib/constants";

describe("validateOutgoingFile", () => {
  it("accepts normal files", () => {
    const file = new File([new Uint8Array(100)], "test.txt");
    expect(validateOutgoingFile(file, false).ok).toBe(true);
  });

  it("rejects oversized files for relay", () => {
    const big = new File([new Uint8Array(RELAY_MAX_FILE_SIZE + 1)], "big.bin");
    const result = validateOutgoingFile(big, true);
    expect(result.ok).toBe(false);
  });
});

describe("validateFileMeta", () => {
  it("accepts valid meta", () => {
    const result = validateFileMeta(
      { type: "meta", name: "doc.pdf", size: 1024, mime: "application/pdf" },
      false
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.meta.name).toBe("doc.pdf");
    }
  });

  it("rejects path traversal names", () => {
    const result = validateFileMeta(
      { type: "meta", name: "../etc/passwd", size: 10, mime: "text/plain" },
      false
    );
    expect(result.ok).toBe(false);
  });

  it("rejects oversized declared size", () => {
    const result = validateFileMeta(
      {
        type: "meta",
        name: "huge.bin",
        size: MAX_FILE_SIZE + 1,
        mime: "application/octet-stream",
      },
      false
    );
    expect(result.ok).toBe(false);
  });
});

describe("canAcceptChunk", () => {
  it("rejects when would exceed declared size", () => {
    const state = createEmptyReceivingState();
    state.size = 100;
    state.received = 90;
    expect(canAcceptChunk(state, 20)).toBe(false);
    expect(canAcceptChunk(state, 10)).toBe(true);
  });

  it("rejects zero or oversized chunks", () => {
    const state = createEmptyReceivingState();
    state.size = 1000;
    expect(canAcceptChunk(state, 0)).toBe(false);
    expect(canAcceptChunk(state, CHUNK_SIZE * 3)).toBe(false);
  });
});

describe("message guards", () => {
  it("detects control messages", () => {
    expect(isControlMessage({ type: "done" })).toBe(true);
    expect(isControlMessage({ type: "abort" })).toBe(true);
    expect(isControlMessage({ type: "meta" })).toBe(false);
  });

  it("detects binary chunks", () => {
    expect(isBinaryChunk(new ArrayBuffer(8))).toBe(true);
    expect(isBinaryChunk(new Uint8Array(4))).toBe(true);
    expect(isBinaryChunk({ type: "meta" })).toBe(false);
  });
});
