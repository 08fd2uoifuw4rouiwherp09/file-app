import type { DataConnection } from "peerjs";
import {
  generateNonce128,
  sha256Hex,
  getSingleFingerprint,
} from "../lib/securityUtils";
import { HANDSHAKE_TIMEOUT_MS, COMPARE_TIMEOUT_MS } from "../lib/constants";
import { getPeerConnection } from "../lib/peerjsAdapter";
import type {
  AuthConfirmMessage,
  AuthRejectMessage,
} from "../types/authentication";
import type { SessionContext } from "./sessionContext";
import {
  clearHandshakeTimeout,
  clearCompareTimeout,
  abortHandshake,
  closeConnection,
} from "./sessionHelpers";

export async function startAuthentication(
  ctx: SessionContext,
  c: DataConnection
): Promise<void> {
  if (!crypto.subtle) {
    abortHandshake(
      ctx,
      "Crypto unavailable",
      "This browser does not expose the Web Crypto API (crypto.subtle). A secure context (HTTPS or localhost) is required for verification."
    );
    return;
  }

  const pc = getPeerConnection(c);
  if (!pc) {
    abortHandshake(
      ctx,
      "Missing peer connection",
      "Could not access the underlying RTCPeerConnection. Cannot extract DTLS fingerprints."
    );
    return;
  }

  const localSdp = pc.localDescription?.sdp;
  const remoteSdp = pc.remoteDescription?.sdp;
  const localFp = getSingleFingerprint(localSdp);
  const remoteFp = getSingleFingerprint(remoteSdp);

  if (!localFp || !remoteFp) {
    abortHandshake(
      ctx,
      "Fingerprint error",
      "Could not extract exactly one DTLS certificate fingerprint from the connection. This can indicate tampering or an unsupported browser. Do not transfer files. Start a new connection."
    );
    return;
  }

  const isInitiator = ctx.isOutgoingRef.current;
  if (isInitiator) {
    ctx.fpInitiatorRef.current = localFp;
    ctx.fpResponderRef.current = remoteFp;
  } else {
    ctx.fpInitiatorRef.current = remoteFp;
    ctx.fpResponderRef.current = localFp;
  }

  const role = isInitiator ? "initiator" : "responder";
  const nonce = generateNonce128();
  ctx.myNonceRef.current = nonce;

  let commitHash: string;
  try {
    commitHash = await sha256Hex(`commit|${role}|${nonce}`);
  } catch (e) {
    if (e instanceof Error && e.message === "CRYPTO_UNAVAILABLE") {
      abortHandshake(
        ctx,
        "Crypto unavailable",
        "Web Crypto API is not available. Use a modern browser over HTTPS."
      );
    } else {
      abortHandshake(ctx, "Crypto error", "Failed to compute commit hash.");
    }
    return;
  }

  ctx.myCommitHashRef.current = commitHash;
  ctx.setAuthPhase("committed");
  ctx.authPhaseRef.current = "committed";

  clearHandshakeTimeout(ctx);
  ctx.handshakeTimeoutRef.current = setTimeout(() => {
    if (
      ctx.authPhaseRef.current === "committed" ||
      ctx.authPhaseRef.current === "revealed"
    ) {
      abortHandshake(
        ctx,
        "Handshake timed out",
        "The other device did not complete the security handshake in time."
      );
    }
  }, HANDSHAKE_TIMEOUT_MS);

  c.send({ type: "auth-commit", hash: commitHash });
  ctx.log("Sent authentication commit");

  if (ctx.remoteCommitHashRef.current) {
    await tryReveal(ctx);
  }
}

export async function tryReveal(ctx: SessionContext): Promise<void> {
  const c = ctx.connRef.current;
  if (!c?.open) return;
  if (!ctx.myNonceRef.current || !ctx.remoteCommitHashRef.current) return;
  if (ctx.authPhaseRef.current !== "committed") return;

  c.send({ type: "auth-reveal", nonce: ctx.myNonceRef.current });
  ctx.setAuthPhase("revealed");
  ctx.authPhaseRef.current = "revealed";
  ctx.log("Sent authentication reveal");

  if (ctx.remoteNonceRef.current) {
    await computeAndShowSAS(ctx);
  }
}

export async function onRemoteReveal(
  ctx: SessionContext,
  nonce: string
): Promise<void> {
  if (typeof nonce !== "string" || !/^[0-9a-f]{32}$/i.test(nonce)) {
    abortHandshake(
      ctx,
      "Invalid message",
      "Malformed reveal received. Connection closed."
    );
    return;
  }

  if (ctx.remoteNonceRef.current) {
    abortHandshake(
      ctx,
      "Invalid message",
      "Duplicate reveal received. Connection closed."
    );
    return;
  }

  if (!ctx.remoteCommitHashRef.current) {
    abortHandshake(
      ctx,
      "Invalid message order",
      "Reveal received before commit. Connection closed."
    );
    return;
  }

  const expected = ctx.remoteCommitHashRef.current;
  const isInitiator = !ctx.isOutgoingRef.current;
  const role = isInitiator ? "initiator" : "responder";

  let actual: string;
  try {
    actual = await sha256Hex(`commit|${role}|${nonce}`);
  } catch {
    abortHandshake(ctx, "Crypto error", "Failed to verify remote commit.");
    return;
  }

  if (actual !== expected.toLowerCase()) {
    abortHandshake(
      ctx,
      "Commit mismatch",
      "The other device's reveal does not match its commit. Possible tampering. Connection closed."
    );
    return;
  }

  ctx.remoteNonceRef.current = nonce;
  ctx.log("Remote reveal verified");

  if (ctx.authPhaseRef.current === "revealed" || ctx.myNonceRef.current) {
    if (ctx.authPhaseRef.current === "committed") {
      await tryReveal(ctx);
    } else {
      await computeAndShowSAS(ctx);
    }
  }
}

export async function computeAndShowSAS(ctx: SessionContext): Promise<void> {
  const fpI = ctx.fpInitiatorRef.current;
  const fpR = ctx.fpResponderRef.current;
  const nI = ctx.isOutgoingRef.current
    ? ctx.myNonceRef.current
    : ctx.remoteNonceRef.current;
  const nR = ctx.isOutgoingRef.current
    ? ctx.remoteNonceRef.current
    : ctx.myNonceRef.current;

  if (!fpI || !fpR || !nI || !nR) {
    abortHandshake(
      ctx,
      "Incomplete data",
      "Missing fingerprints or nonces when computing the security code."
    );
    return;
  }

  let hashHex: string;
  try {
    hashHex = await sha256Hex(`sas|${fpI}|${fpR}|${nI}|${nR}`);
  } catch {
    abortHandshake(ctx, "Crypto error", "Failed to compute the security code.");
    return;
  }

  const bytes = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    bytes[i] = parseInt(hashHex.slice(i * 2, i * 2 + 2), 16);
  }
  const view = new DataView(bytes.buffer);
  const u32 = view.getUint32(0, false);
  const code = (u32 % 1_000_000).toString().padStart(6, "0");

  clearHandshakeTimeout(ctx);
  ctx.setVerificationCode(code);
  ctx.setAuthPhase("compare");
  ctx.authPhaseRef.current = "compare";
  ctx.log("Verification code ready");

  clearCompareTimeout(ctx);
  ctx.compareTimeoutRef.current = setTimeout(() => {
    if (ctx.authPhaseRef.current === "compare") {
      abortHandshake(
        ctx,
        "Confirmation timed out",
        "The security code wasn't confirmed in time. Start a new connection."
      );
    }
  }, COMPARE_TIMEOUT_MS);
}

export function confirmMatch(ctx: SessionContext): void {
  if (!ctx.connRef.current?.open || ctx.authPhaseRef.current !== "compare") {
    return;
  }

  ctx.localConfirmedRef.current = true;
  ctx.setLocalConfirmed(true);
  clearCompareTimeout(ctx);
  ctx.connRef.current.send({
    type: "auth-confirm",
  } satisfies AuthConfirmMessage);
  ctx.log("You confirmed the codes match");

  if (ctx.remoteConfirmedRef.current) {
    finalizeVerification(ctx);
  }
}

export function rejectMatch(ctx: SessionContext): void {
  if (!ctx.connRef.current?.open) return;
  clearCompareTimeout(ctx);
  ctx.connRef.current.send({
    type: "auth-reject",
  } satisfies AuthRejectMessage);
  ctx.log("You rejected the codes");
  closeConnection(ctx, "Verification rejected");
}

export function finalizeVerification(ctx: SessionContext): void {
  clearCompareTimeout(ctx);
  ctx.setAuthPhase("success");
  ctx.authPhaseRef.current = "success";
  ctx.setIsVerified(true);
  ctx.setConnStatusText(
    ctx.isRelayRef.current || ctx.relayForcedRef.current
      ? "Secure relay connection"
      : "Secure connection"
  );
  ctx.setConnErrorDetail(null);
  ctx.log("Both sides confirmed — verified");

  setTimeout(() => {
    ctx.setAuthPhase("verified");
    ctx.authPhaseRef.current = "verified";
  }, 1600);
}
