import {
  generateNonce128,
  sha256Hex,
  getSingleFingerprint,
} from "../lib/securityUtils";

/**
 * Pure authentication helpers for the commit-reveal SAS protocol.
 * No React dependencies — safe to unit-test in isolation.
 *
 * Security note: The SAS comparison step is what provides MITM protection.
 * Fingerprint extraction alone does not authenticate human identity.
 */

export interface AuthMaterial {
  nonce: string;
  commitHash: string;
}

/** Generate a fresh 128-bit nonce and its SHA-256 commitment. */
export async function createAuthMaterial(): Promise<AuthMaterial> {
  const nonce = generateNonce128();
  const commitHash = await sha256Hex(nonce);
  return { nonce, commitHash };
}

/**
 * Verify that a revealed nonce matches a previously received commit hash.
 * Returns true only when the hash of the nonce equals the commit.
 */
export async function verifyCommit(
  nonce: string,
  expectedCommitHash: string
): Promise<boolean> {
  if (!nonce || !expectedCommitHash) return false;
  if (nonce.length !== 32) return false; // 128-bit hex
  if (!/^[0-9a-f]+$/i.test(nonce)) return false;
  if (!/^[0-9a-f]+$/i.test(expectedCommitHash)) return false;

  const actual = await sha256Hex(nonce);
  return actual === expectedCommitHash.toLowerCase();
}

/**
 * Derive a short authentication string from ordered nonces + fingerprints.
 * Ordering is deterministic so both peers compute the same SAS.
 */
export async function deriveSAS(
  localNonce: string,
  remoteNonce: string,
  localIsInitiator: boolean,
  fpLocal: string | null,
  fpRemote: string | null
): Promise<string> {
  // Deterministic order: initiator nonce first, then responder
  const n1 = localIsInitiator ? localNonce : remoteNonce;
  const n2 = localIsInitiator ? remoteNonce : localNonce;
  const f1 = localIsInitiator ? (fpLocal ?? "") : (fpRemote ?? "");
  const f2 = localIsInitiator ? (fpRemote ?? "") : (fpLocal ?? "");

  const material = `${n1}|${n2}|${f1}|${f2}`;
  const hash = await sha256Hex(material);
  // 6 decimal digits from first 3 bytes
  const num = parseInt(hash.slice(0, 6), 16) % 1_000_000;
  return num.toString().padStart(6, "0");
}

/** Extract a single DTLS fingerprint from an SDP offer/answer. */
export function extractConnectionFingerprint(
  sdp: string | null | undefined
): string | null {
  return getSingleFingerprint(sdp);
}

/** Runtime type guard for auth-commit messages */
export function isAuthCommitMessage(
  data: unknown
): data is { type: "auth-commit"; hash: string } {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === "auth-commit" &&
    typeof (data as { hash?: unknown }).hash === "string" &&
    /^[0-9a-f]{64}$/i.test((data as { hash: string }).hash)
  );
}

/** Runtime type guard for auth-reveal messages */
export function isAuthRevealMessage(
  data: unknown
): data is { type: "auth-reveal"; nonce: string } {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === "auth-reveal" &&
    typeof (data as { nonce?: unknown }).nonce === "string" &&
    /^[0-9a-f]{32}$/i.test((data as { nonce: string }).nonce)
  );
}

export function isAuthConfirmMessage(
  data: unknown
): data is { type: "auth-confirm" } {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === "auth-confirm"
  );
}

export function isAuthRejectMessage(
  data: unknown
): data is { type: "auth-reject" } {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === "auth-reject"
  );
}
