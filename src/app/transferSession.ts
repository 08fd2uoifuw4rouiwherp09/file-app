import {
  CHUNK_SIZE,
  HIGH_WATER,
  MAX_FILE_SIZE,
  RELAY_MAX_FILE_SIZE,
  CHUNK_GROUP_SIZE,
  PROGRESS_THROTTLE_MS,
  SPEED_WINDOW_MS,
} from "../lib/constants";
import { formatBytes, formatSpeed } from "../lib/formatUtils";
import { getDataChannel } from "../lib/peerjsAdapter";
import { validateFileMeta, canAcceptChunk } from "../services/fileTransferService";
import type { FileMeta, ControlMessage, ReceivedFile } from "../types/transfer";
import type { AuthCommitMessage, AuthRevealMessage } from "../types/authentication";
import type { SessionContext } from "./sessionContext";
import { resetReceiving, abortHandshake, closeConnection } from "./sessionHelpers";
import { tryReveal, onRemoteReveal, finalizeVerification } from "./authSession";

export function currentFileLimit(ctx: SessionContext): number {
  return ctx.isRelayRef.current || ctx.relayForcedRef.current
    ? RELAY_MAX_FILE_SIZE
    : MAX_FILE_SIZE;
}

export function updateSendSpeed(ctx: SessionContext, bytes: number): void {
  const now = performance.now();
  ctx.sendBytesRef.current = bytes;
  ctx.sendSpeedSamples.current.push({ t: now, bytes });
  const cutoff = now - SPEED_WINDOW_MS;
  ctx.sendSpeedSamples.current = ctx.sendSpeedSamples.current.filter(
    (s) => s.t >= cutoff
  );
  if (ctx.sendSpeedSamples.current.length >= 2) {
    const first = ctx.sendSpeedSamples.current[0]!;
    const last =
      ctx.sendSpeedSamples.current[ctx.sendSpeedSamples.current.length - 1]!;
    const dt = (last.t - first.t) / 1000;
    if (dt > 0.05) {
      ctx.setSendSpeed(formatSpeed((last.bytes - first.bytes) / dt));
    }
  }
}

export function updateRecvSpeed(ctx: SessionContext, bytes: number): void {
  const now = performance.now();
  ctx.recvBytesRef.current = bytes;
  ctx.recvSpeedSamples.current.push({ t: now, bytes });
  const cutoff = now - SPEED_WINDOW_MS;
  ctx.recvSpeedSamples.current = ctx.recvSpeedSamples.current.filter(
    (s) => s.t >= cutoff
  );
  if (ctx.recvSpeedSamples.current.length >= 2) {
    const first = ctx.recvSpeedSamples.current[0]!;
    const last =
      ctx.recvSpeedSamples.current[ctx.recvSpeedSamples.current.length - 1]!;
    const dt = (last.t - first.t) / 1000;
    if (dt > 0.05) {
      ctx.setRecvSpeed(formatSpeed((last.bytes - first.bytes) / dt));
    }
  }
}

export async function sendFile(
  ctx: SessionContext,
  file: File
): Promise<void> {
  const conn = ctx.connRef.current;
  if (!file || !conn?.open || !ctx.isVerifiedRef.current) return;

  ctx.setFileSizeWarning(null);
  const limit = currentFileLimit(ctx);
  if (file.size > limit) {
    const msg =
      limit === RELAY_MAX_FILE_SIZE
        ? `File too large for a relay connection. Max ${formatBytes(RELAY_MAX_FILE_SIZE)}.`
        : `File too large. Max ${formatBytes(MAX_FILE_SIZE)}.`;
    ctx.setFileSizeWarning(msg);
    ctx.log(msg);
    return;
  }

  ctx.abortRef.current = false;
  ctx.setIsSending(true);
  ctx.setSendProgress(0);
  ctx.setSendLabel(`0% · 0 B / ${formatBytes(file.size)}`);
  ctx.setSendSpeed("");
  ctx.sendSpeedSamples.current = [];
  ctx.sendBytesRef.current = 0;
  ctx.lastSendProgress.current = 0;
  ctx.log("Sending " + file.name);

  const meta: FileMeta = {
    type: "meta",
    name: file.name,
    size: file.size,
    mime: file.type || "application/octet-stream",
  };
  conn.send(meta);

  let offset = 0;
  const total = file.size;

  while (offset < total && !ctx.abortRef.current) {
    const dc = getDataChannel(conn);
    if (dc && dc.bufferedAmount > HIGH_WATER) {
      await new Promise<void>((resolve) => {
        const onLow = () => {
          dc.removeEventListener("bufferedamountlow", onLow);
          resolve();
        };
        dc.bufferedAmountLowThreshold = HIGH_WATER / 2;
        dc.addEventListener("bufferedamountlow", onLow);
        setTimeout(resolve, 100);
      });
    }

    const slice = file.slice(offset, offset + CHUNK_SIZE);
    const buffer = await slice.arrayBuffer();
    conn.send(buffer);
    offset += buffer.byteLength;

    const now = performance.now();
    if (
      now - ctx.lastSendProgress.current >= PROGRESS_THROTTLE_MS ||
      offset >= total
    ) {
      ctx.lastSendProgress.current = now;
      const pct = Math.min(100, Math.round((offset / total) * 100));
      ctx.setSendProgress(pct);
      ctx.setSendLabel(
        `${pct}% · ${formatBytes(offset)} / ${formatBytes(total)}`
      );
      updateSendSpeed(ctx, offset);
    }
  }

  if (!ctx.abortRef.current) {
    conn.send({ type: "done" } satisfies ControlMessage);
    ctx.log("File sent successfully");
  }

  ctx.setSelectedFile(null);
  if (ctx.fileInputRef.current) {
    ctx.fileInputRef.current.value = "";
  }

  ctx.setIsSending(false);
  ctx.setSendSpeed("");

  if (!ctx.abortRef.current) {
    setTimeout(() => {
      ctx.setSendProgress(0);
      ctx.setSendLabel("");
    }, 1600);
  } else {
    ctx.setSendProgress(0);
    ctx.setSendLabel("");
  }
}

export function handleIncoming(ctx: SessionContext, data: unknown): void {
  if (typeof data === "object" && data !== null && "type" in data) {
    const msg = data as { type: string };

    if (msg.type === "auth-commit") {
      if (
        ctx.authPhaseRef.current !== "idle" &&
        ctx.authPhaseRef.current !== "committed"
      ) {
        abortHandshake(
          ctx,
          "Invalid message order",
          "Received an unexpected commit. Possible protocol violation."
        );
        return;
      }
      const hash = (data as AuthCommitMessage).hash;
      if (typeof hash !== "string" || !/^[0-9a-f]{64}$/i.test(hash)) {
        abortHandshake(
          ctx,
          "Invalid message",
          "The other device sent a malformed commit hash. Connection closed."
        );
        return;
      }
      if (ctx.remoteCommitHashRef.current) {
        abortHandshake(
          ctx,
          "Invalid message",
          "Duplicate commit received. Connection closed."
        );
        return;
      }
      ctx.remoteCommitHashRef.current = hash;
      ctx.log("Received authentication commit");
      if (ctx.authPhaseRef.current === "committed") {
        void tryReveal(ctx);
      }
      return;
    }

    if (msg.type === "auth-reveal") {
      void onRemoteReveal(ctx, (data as AuthRevealMessage).nonce);
      return;
    }

    if (msg.type === "auth-confirm") {
      const phase = ctx.authPhaseRef.current;
      if (
        phase === "committed" ||
        phase === "revealed" ||
        phase === "compare" ||
        phase === "success"
      ) {
        ctx.remoteConfirmedRef.current = true;
        ctx.setRemoteConfirmed(true);
        ctx.log("Remote confirmed");
        if (ctx.localConfirmedRef.current && phase === "compare") {
          finalizeVerification(ctx);
        }
      }
      return;
    }

    if (msg.type === "auth-reject") {
      ctx.log("Remote rejected");
      closeConnection(ctx, "Verification rejected by peer");
      return;
    }
  }

  if (
    typeof data === "object" &&
    data !== null &&
    !(data instanceof ArrayBuffer) &&
    !(data instanceof Uint8Array)
  ) {
    const msg = data as { type: string };
    if (msg.type === "meta") {
      if (!ctx.isVerifiedRef.current) {
        ctx.log("Rejected file: not verified");
        return;
      }
      const validated = validateFileMeta(data, ctx.isRelayRef.current);
      if (!validated.ok) {
        ctx.log(`Rejected file meta: ${validated.reason}`);
        ctx.connRef.current?.send({ type: "abort" } satisfies ControlMessage);
        return;
      }
      const meta = validated.meta;
      ctx.receivingRef.current = {
        name: meta.name,
        size: meta.size,
        type: meta.mime,
        groupChunks: [],
        currentGroup: [],
        currentGroupSize: 0,
        received: 0,
      };
      ctx.lastRecvProgress.current = 0;
      ctx.recvSpeedSamples.current = [];
      ctx.recvBytesRef.current = 0;
      ctx.setIsReceiving(true);
      ctx.setRecvProgress(0);
      ctx.setRecvLabel(`Receiving ${meta.name}`);
      ctx.setRecvSpeed("");
      ctx.log(`Incoming: ${meta.name} (${formatBytes(meta.size)})`);
    } else if (msg.type === "done") {
      finishReceive(ctx);
    } else if (msg.type === "abort") {
      ctx.log("Transfer aborted by peer");
      resetReceiving(ctx);
    }
    return;
  }

  if (!ctx.isVerifiedRef.current) return;

  let buf: ArrayBuffer;
  if (data instanceof ArrayBuffer) {
    buf = data;
  } else if (data instanceof Uint8Array) {
    buf = data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength
    ) as ArrayBuffer;
  } else {
    return;
  }

  const r = ctx.receivingRef.current;
  if (!r.name) return;

  if (!canAcceptChunk(r, buf.byteLength)) {
    ctx.log(
      "Rejected chunk: would exceed declared file size or invalid length"
    );
    ctx.connRef.current?.send({ type: "abort" } satisfies ControlMessage);
    resetReceiving(ctx);
    return;
  }

  r.currentGroup.push(buf);
  r.currentGroupSize += buf.byteLength;
  r.received += buf.byteLength;

  if (r.currentGroupSize >= CHUNK_GROUP_SIZE) {
    r.groupChunks.push(new Blob(r.currentGroup));
    r.currentGroup = [];
    r.currentGroupSize = 0;
  }

  const now = performance.now();
  if (
    now - ctx.lastRecvProgress.current >= PROGRESS_THROTTLE_MS ||
    r.received >= r.size
  ) {
    ctx.lastRecvProgress.current = now;
    const pct = r.size
      ? Math.min(100, Math.round((r.received / r.size) * 100))
      : 0;
    ctx.setRecvProgress(pct);
    ctx.setRecvLabel(
      `${pct}% · ${formatBytes(r.received)} / ${formatBytes(r.size)}`
    );
    updateRecvSpeed(ctx, r.received);
  }
}

export function finishReceive(ctx: SessionContext): void {
  const r = ctx.receivingRef.current;
  if (!r.name) return;

  if (r.received !== r.size) {
    ctx.log(
      `Incomplete transfer: got ${r.received} of ${r.size} bytes — discarding`
    );
    resetReceiving(ctx);
    return;
  }

  if (r.currentGroup.length > 0) {
    r.groupChunks.push(new Blob(r.currentGroup));
    r.currentGroup = [];
    r.currentGroupSize = 0;
  }

  const blob = new Blob(r.groupChunks, { type: r.type });
  const url = URL.createObjectURL(blob);
  ctx.receivedUrlsRef.current.add(url);

  const received: ReceivedFile = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: r.name || "download",
    size: r.size,
    type: r.type,
    url,
  };

  ctx.setReceivedFiles((prev) => [received, ...prev]);
  ctx.log(`File ready: ${r.name}`);
  ctx.setRecvProgress(100);
  ctx.setRecvLabel(`Ready — ${r.name}`);
  ctx.setRecvSpeed("");

  r.groupChunks = [];
  r.currentGroup = [];
  r.currentGroupSize = 0;
  r.received = 0;
  r.name = null;

  setTimeout(() => {
    ctx.setIsReceiving(false);
    ctx.setRecvProgress(0);
    ctx.setRecvLabel("");
  }, 1800);
}
import type { DataConnection } from "peerjs";
import {
  CHUNK_SIZE,
  HIGH_WATER,
  MAX_FILE_SIZE,
  RELAY_MAX_FILE_SIZE,
  CHUNK_GROUP_SIZE,
  PROGRESS_THROTTLE_MS,
  SPEED_WINDOW_MS,
} from "../lib/constants";
import { formatBytes, formatSpeed } from "../lib/formatUtils";
import { getDataChannel } from "../lib/peerjsAdapter";
import { validateFileMeta, canAcceptChunk } from "../services/fileTransferService";
import type { FileMeta, ControlMessage, ReceivedFile } from "../types/transfer";
import type { AuthCommitMessage, AuthRevealMessage } from "../types/authentication";
import type { SessionContext } from "./sessionContext";
import { resetReceiving, abortHandshake, closeConnection } from "./sessionHelpers";
import { tryReveal, onRemoteReveal, finalizeVerification } from "./authSession";

export function currentFileLimit(ctx: SessionContext): number {
  return ctx.isRelayRef.current || ctx.relayForcedRef.current
    ? RELAY_MAX_FILE_SIZE
    : MAX_FILE_SIZE;
}

export function updateSendSpeed(ctx: SessionContext, bytes: number): void {
  const now = performance.now();
  ctx.sendBytesRef.current = bytes;
  ctx.sendSpeedSamples.current.push({ t: now, bytes });
  const cutoff = now - SPEED_WINDOW_MS;
  ctx.sendSpeedSamples.current = ctx.sendSpeedSamples.current.filter(
    (s) => s.t >= cutoff
  );
  if (ctx.sendSpeedSamples.current.length >= 2) {
    const first = ctx.sendSpeedSamples.current[0]!;
    const last =
      ctx.sendSpeedSamples.current[ctx.sendSpeedSamples.current.length - 1]!;
    const dt = (last.t - first.t) / 1000;
    if (dt > 0.05) {
      ctx.setSendSpeed(formatSpeed((last.bytes - first.bytes) / dt));
    }
  }
}

export function updateRecvSpeed(ctx: SessionContext, bytes: number): void {
  const now = performance.now();
  ctx.recvBytesRef.current = bytes;
  ctx.recvSpeedSamples.current.push({ t: now, bytes });
  const cutoff = now - SPEED_WINDOW_MS;
  ctx.recvSpeedSamples.current = ctx.recvSpeedSamples.current.filter(
    (s) => s.t >= cutoff
  );
  if (ctx.recvSpeedSamples.current.length >= 2) {
    const first = ctx.recvSpeedSamples.current[0]!;
    const last =
      ctx.recvSpeedSamples.current[ctx.recvSpeedSamples.current.length - 1]!;
    const dt = (last.t - first.t) / 1000;
    if (dt > 0.05) {
      ctx.setRecvSpeed(formatSpeed((last.bytes - first.bytes) / dt));
    }
  }
}

export async function sendFile(
  ctx: SessionContext,
  file: File
): Promise<void> {
  const conn = ctx.connRef.current;
  if (!file || !conn?.open || !ctx.isVerifiedRef.current) return;

  ctx.setFileSizeWarning(null);
  const limit = currentFileLimit(ctx);
  if (file.size > limit) {
    const msg =
      limit === RELAY_MAX_FILE_SIZE
        ? `File too large for a relay connection. Max ${formatBytes(RELAY_MAX_FILE_SIZE)}.`
        : `File too large. Max ${formatBytes(MAX_FILE_SIZE)}.`;
    ctx.setFileSizeWarning(msg);
    ctx.log(msg);
    return;
  }

  ctx.abortRef.current = false;
  ctx.setIsSending(true);
  ctx.setSendProgress(0);
  ctx.setSendLabel(`0% · 0 B / ${formatBytes(file.size)}`);
  ctx.setSendSpeed("");
  ctx.sendSpeedSamples.current = [];
  ctx.sendBytesRef.current = 0;
  ctx.lastSendProgress.current = 0;
  ctx.log("Sending " + file.name);

  const meta: FileMeta = {
    type: "meta",
    name: file.name,
    size: file.size,
    mime: file.type || "application/octet-stream",
  };
  conn.send(meta);

  let offset = 0;
  const total = file.size;

  while (offset < total && !ctx.abortRef.current) {
    const dc = getDataChannel(conn);
    if (dc && dc.bufferedAmount > HIGH_WATER) {
      await new Promise<void>((resolve) => {
        const onLow = () => {
          dc.removeEventListener("bufferedamountlow", onLow);
          resolve();
        };
        dc.bufferedAmountLowThreshold = HIGH_WATER / 2;
        dc.addEventListener("bufferedamountlow", onLow);
        setTimeout(resolve, 100);
      });
    }

    const slice = file.slice(offset, offset + CHUNK_SIZE);
    const buffer = await slice.arrayBuffer();
    conn.send(buffer);
    offset += buffer.byteLength;

    const now = performance.now();
    if (
      now - ctx.lastSendProgress.current >= PROGRESS_THROTTLE_MS ||
      offset >= total
    ) {
      ctx.lastSendProgress.current = now;
      const pct = Math.min(100, Math.round((offset / total) * 100));
      ctx.setSendProgress(pct);
      ctx.setSendLabel(
        `${pct}% · ${formatBytes(offset)} / ${formatBytes(total)}`
      );
      updateSendSpeed(ctx, offset);
    }
  }

  if (!ctx.abortRef.current) {
    conn.send({ type: "done" } satisfies ControlMessage);
    ctx.log("File sent successfully");
  }

  ctx.setSelectedFile(null);
  if (ctx.fileInputRef.current) {
    ctx.fileInputRef.current.value = "";
  }

  ctx.setIsSending(false);
  ctx.setSendSpeed("");

  if (!ctx.abortRef.current) {
    setTimeout(() => {
      ctx.setSendProgress(0);
      ctx.setSendLabel("");
    }, 1600);
  } else {
    ctx.setSendProgress(0);
    ctx.setSendLabel("");
  }
}

export function handleIncoming(ctx: SessionContext, data: unknown): void {
  if (typeof data === "object" && data !== null && "type" in data) {
    const msg = data as { type: string };

    if (msg.type === "auth-commit") {
      if (
        ctx.authPhaseRef.current !== "idle" &&
        ctx.authPhaseRef.current !== "committed"
      ) {
        abortHandshake(
          ctx,
          "Invalid message order",
          "Received an unexpected commit. Possible protocol violation."
        );
        return;
      }
      const hash = (data as AuthCommitMessage).hash;
      if (typeof hash !== "string" || !/^[0-9a-f]{64}$/i.test(hash)) {
        abortHandshake(
          ctx,
          "Invalid message",
          "The other device sent a malformed commit hash. Connection closed."
        );
        return;
      }
      if (ctx.remoteCommitHashRef.current) {
        abortHandshake(
          ctx,
          "Invalid message",
          "Duplicate commit received. Connection closed."
        );
        return;
      }
      ctx.remoteCommitHashRef.current = hash;
      ctx.log("Received authentication commit");
      if (ctx.authPhaseRef.current === "committed") {
        void tryReveal(ctx);
      }
      return;
    }

    if (msg.type === "auth-reveal") {
      void onRemoteReveal(ctx, (data as AuthRevealMessage).nonce);
      return;
    }

    if (msg.type === "auth-confirm") {
      const phase = ctx.authPhaseRef.current;
      if (
        phase === "committed" ||
        phase === "revealed" ||
        phase === "compare" ||
        phase === "success"
      ) {
        ctx.remoteConfirmedRef.current = true;
        ctx.setRemoteConfirmed(true);
        ctx.log("Remote confirmed");
        if (ctx.localConfirmedRef.current && phase === "compare") {
          finalizeVerification(ctx);
        }
      }
      return;
    }

    if (msg.type === "auth-reject") {
      ctx.log("Remote rejected");
      closeConnection(ctx, "Verification rejected by peer");
      return;
    }
  }

  if (
    typeof data === "object" &&
    data !== null &&
    !(data instanceof ArrayBuffer) &&
    !(data instanceof Uint8Array)
  ) {
    const msg = data as { type: string };
    if (msg.type === "meta") {
      if (!ctx.isVerifiedRef.current) {
        ctx.log("Rejected file: not verified");
        return;
      }
      const validated = validateFileMeta(data, ctx.isRelayRef.current);
      if (!validated.ok) {
        ctx.log(`Rejected file meta: ${validated.reason}`);
        ctx.connRef.current?.send({ type: "abort" } satisfies ControlMessage);
        return;
      }
      const meta = validated.meta;
      ctx.receivingRef.current = {
        name: meta.name,
        size: meta.size,
        type: meta.mime,
        groupChunks: [],
        currentGroup: [],
        currentGroupSize: 0,
        received: 0,
      };
      ctx.lastRecvProgress.current = 0;
      ctx.recvSpeedSamples.current = [];
      ctx.recvBytesRef.current = 0;
      ctx.setIsReceiving(true);
      ctx.setRecvProgress(0);
      ctx.setRecvLabel(`Receiving ${meta.name}`);
      ctx.setRecvSpeed("");
      ctx.log(`Incoming: ${meta.name} (${formatBytes(meta.size)})`);
    } else if (msg.type === "done") {
      finishReceive(ctx);
    } else if (msg.type === "abort") {
      ctx.log("Transfer aborted by peer");
      resetReceiving(ctx);
    }
    return;
  }

  if (!ctx.isVerifiedRef.current) return;

  let buf: ArrayBuffer;
  if (data instanceof ArrayBuffer) {
    buf = data;
  } else if (data instanceof Uint8Array) {
    buf = data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength
    ) as ArrayBuffer;
  } else {
    return;
  }

  const r = ctx.receivingRef.current;
  if (!r.name) return;

  if (!canAcceptChunk(r, buf.byteLength)) {
    ctx.log(
      "Rejected chunk: would exceed declared file size or invalid length"
    );
    ctx.connRef.current?.send({ type: "abort" } satisfies ControlMessage);
    resetReceiving(ctx);
    return;
  }

  r.currentGroup.push(buf);
  r.currentGroupSize += buf.byteLength;
  r.received += buf.byteLength;

  if (r.currentGroupSize >= CHUNK_GROUP_SIZE) {
    r.groupChunks.push(new Blob(r.currentGroup));
    r.currentGroup = [];
    r.currentGroupSize = 0;
  }

  const now = performance.now();
  if (
    now - ctx.lastRecvProgress.current >= PROGRESS_THROTTLE_MS ||
    r.received >= r.size
  ) {
    ctx.lastRecvProgress.current = now;
    const pct = r.size
      ? Math.min(100, Math.round((r.received / r.size) * 100))
      : 0;
    ctx.setRecvProgress(pct);
    ctx.setRecvLabel(
      `${pct}% · ${formatBytes(r.received)} / ${formatBytes(r.size)}`
    );
    updateRecvSpeed(ctx, r.received);
  }
}

export function finishReceive(ctx: SessionContext): void {
  const r = ctx.receivingRef.current;
  if (!r.name) return;

  if (r.received !== r.size) {
    ctx.log(
      `Incomplete transfer: got ${r.received} of ${r.size} bytes — discarding`
    );
    resetReceiving(ctx);
    return;
  }

  if (r.currentGroup.length > 0) {
    r.groupChunks.push(new Blob(r.currentGroup));
    r.currentGroup = [];
    r.currentGroupSize = 0;
  }

  const blob = new Blob(r.groupChunks, { type: r.type });
  const url = URL.createObjectURL(blob);
  ctx.receivedUrlsRef.current.add(url);

  const received: ReceivedFile = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: r.name || "download",
    size: r.size,
    type: r.type,
    url,
  };

  ctx.setReceivedFiles((prev) => [received, ...prev]);
  ctx.log(`File ready: ${r.name}`);
  ctx.setRecvProgress(100);
  ctx.setRecvLabel(`Ready — ${r.name}`);
  ctx.setRecvSpeed("");

  r.groupChunks = [];
  r.currentGroup = [];
  r.currentGroupSize = 0;
  r.received = 0;
  r.name = null;

  setTimeout(() => {
    ctx.setIsReceiving(false);
    ctx.setRecvProgress(0);
    ctx.setRecvLabel("");
  }, 1800);
}
