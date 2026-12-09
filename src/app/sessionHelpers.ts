import type { SessionContext } from "./sessionContext";
import { createEmptyReceiving } from "./sessionContext";
import type { ReceivedFile } from "../types/transfer";

export function clearConnectTimeout(ctx: SessionContext): void {
  if (ctx.connectTimeoutRef.current) {
    clearTimeout(ctx.connectTimeoutRef.current);
    ctx.connectTimeoutRef.current = null;
  }
}

export function clearHandshakeTimeout(ctx: SessionContext): void {
  if (ctx.handshakeTimeoutRef.current) {
    clearTimeout(ctx.handshakeTimeoutRef.current);
    ctx.handshakeTimeoutRef.current = null;
  }
}

export function clearCompareTimeout(ctx: SessionContext): void {
  if (ctx.compareTimeoutRef.current) {
    clearTimeout(ctx.compareTimeoutRef.current);
    ctx.compareTimeoutRef.current = null;
  }
}

export function stopRoutePolling(ctx: SessionContext): void {
  if (ctx.routePollRef.current) {
    clearInterval(ctx.routePollRef.current);
    ctx.routePollRef.current = null;
  }
}

export function setConnectionError(
  ctx: SessionContext,
  short: string,
  detail: string
): void {
  clearConnectTimeout(ctx);
  clearHandshakeTimeout(ctx);
  clearCompareTimeout(ctx);
  stopRoutePolling(ctx);
  ctx.setConnStatus("error");
  ctx.setConnStatusText(short);
  ctx.setConnErrorDetail(detail);
}

export function resetReceiving(ctx: SessionContext): void {
  ctx.receivingRef.current = createEmptyReceiving();
  ctx.setIsReceiving(false);
  ctx.setRecvProgress(0);
  ctx.setRecvLabel("");
  ctx.setRecvSpeed("");
  ctx.recvSpeedSamples.current = [];
  ctx.recvBytesRef.current = 0;
}

export function resetAuth(ctx: SessionContext): void {
  ctx.myNonceRef.current = null;
  ctx.myCommitHashRef.current = null;
  ctx.remoteCommitHashRef.current = null;
  ctx.remoteNonceRef.current = null;
  ctx.localConfirmedRef.current = false;
  ctx.remoteConfirmedRef.current = false;
  ctx.fpInitiatorRef.current = null;
  ctx.fpResponderRef.current = null;
  ctx.setVerificationCode(null);
  ctx.setIsVerified(false);
  ctx.setLocalConfirmed(false);
  ctx.setRemoteConfirmed(false);
  ctx.setAuthPhase("idle");
  ctx.authPhaseRef.current = "idle";
  clearHandshakeTimeout(ctx);
  clearCompareTimeout(ctx);
}

export function closeConnection(ctx: SessionContext, reason?: string): void {
  clearConnectTimeout(ctx);
  clearHandshakeTimeout(ctx);
  clearCompareTimeout(ctx);
  stopRoutePolling(ctx);
  if (ctx.connRef.current) {
    ctx.connRef.current.close();
    ctx.connRef.current = null;
  }
  ctx.setConnStatus(null);
  ctx.setConnStatusText("");
  ctx.setConnErrorDetail(null);
  ctx.setIsRelay(false);
  ctx.setRelayForced(false);
  ctx.setRouteInfo(null);
  ctx.setFileSizeWarning(null);
  resetAuth(ctx);
  resetReceiving(ctx);
  if (reason) ctx.log(reason);
}

export function abortHandshake(
  ctx: SessionContext,
  short: string,
  detail: string
): void {
  ctx.log(`Handshake aborted: ${short}`);
  setConnectionError(ctx, short, detail);
  if (ctx.connRef.current) {
    try {
      ctx.connRef.current.close();
    } catch {
      /* ignore */
    }
    ctx.connRef.current = null;
  }
  resetAuth(ctx);
  resetReceiving(ctx);
  ctx.setIsRelay(false);
  ctx.setRelayForced(false);
  ctx.setRouteInfo(null);
}

export function downloadReceivedFile(
  ctx: SessionContext,
  file: ReceivedFile
): void {
  const a = document.createElement("a");
  a.href = file.url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  ctx.log(`Download started: ${file.name}`);
}

export function deleteReceivedFile(ctx: SessionContext, id: string): void {
  ctx.setReceivedFiles((prev) => {
    const file = prev.find((f) => f.id === id);
    if (file) {
      URL.revokeObjectURL(file.url);
      ctx.receivedUrlsRef.current.delete(file.url);
    }
    return prev.filter((f) => f.id !== id);
  });
  ctx.log("File removed from session");
}
