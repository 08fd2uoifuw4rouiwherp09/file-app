/** Convert an ArrayBuffer or Uint8Array to a lowercase hex string */
export function bytesToHex(buf: ArrayBuffer | Uint8Array): string {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(u8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** SHA-256 hash of a UTF-8 string, returned as lowercase hex */
export async function sha256Hex(message: string): Promise<string> {
  if (!crypto.subtle) {
    throw new Error("CRYPTO_UNAVAILABLE");
  }
  const data = new TextEncoder().encode(message);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(hash);
}

/** Cryptographically strong 128-bit nonce as lowercase hex */
export function generateNonce128(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Extract distinct normalized fingerprints from an SDP string.
 * Normalize: algorithm lowercase, hex value uppercase.
 */
export function extractFingerprints(
  sdp: string | null | undefined
): Set<string> {
  const result = new Set<string>();
  if (!sdp) return result;
  const lines = sdp.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^a=fingerprint:\s*(\S+)\s+(\S+)/i);
    if (m) {
      const alg = m[1]!.toLowerCase();
      const value = m[2]!.toUpperCase();
      result.add(`${alg} ${value}`);
    }
  }
  return result;
}

/** Return the single fingerprint if the SDP contains exactly one */
export function getSingleFingerprint(
  sdp: string | null | undefined
): string | null {
  const fps = extractFingerprints(sdp);
  if (fps.size !== 1) return null;
  return [...fps][0]!;
}
