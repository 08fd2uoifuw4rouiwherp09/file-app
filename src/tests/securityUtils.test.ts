import { describe, it, expect } from "vitest";
import {
  bytesToHex,
  generateNonce128,
  sha256Hex,
  extractFingerprints,
  getSingleFingerprint,
} from "../lib/securityUtils";

describe("bytesToHex", () => {
  it("converts bytes to lowercase hex", () => {
    expect(bytesToHex(new Uint8Array([0, 15, 255]))).toBe("000fff");
  });
});

describe("generateNonce128", () => {
  it("returns 32 hex chars", () => {
    const n = generateNonce128();
    expect(n).toMatch(/^[0-9a-f]{32}$/);
  });

  it("produces unique values", () => {
    expect(generateNonce128()).not.toBe(generateNonce128());
  });
});

describe("sha256Hex", () => {
  it("hashes known input", async () => {
    // SHA-256 of empty string
    const h = await sha256Hex("");
    expect(h).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
  });
});

describe("extractFingerprints", () => {
  it("extracts and normalizes fingerprints", () => {
    const sdp = [
      "v=0",
      "a=fingerprint:sha-256 AB:CD:EF:00",
      "a=fingerprint:SHA-256 ab:cd:ef:00",
    ].join("\r\n");
    const fps = extractFingerprints(sdp);
    expect(fps.size).toBe(1);
    expect([...fps][0]).toBe("sha-256 AB:CD:EF:00");
  });

  it("returns empty set for missing sdp", () => {
    expect(extractFingerprints(null).size).toBe(0);
    expect(extractFingerprints(undefined).size).toBe(0);
  });
});

describe("getSingleFingerprint", () => {
  it("returns null when zero or multiple", () => {
    expect(getSingleFingerprint("")).toBeNull();
    const multi = "a=fingerprint:sha-256 AA\r\na=fingerprint:sha-256 BB";
    expect(getSingleFingerprint(multi)).toBeNull();
  });
});
