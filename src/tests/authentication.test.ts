import { describe, it, expect } from "vitest";
import {
  createAuthMaterial,
  verifyCommit,
  deriveSAS,
  isAuthCommitMessage,
  isAuthRevealMessage,
  isAuthConfirmMessage,
  isAuthRejectMessage,
} from "../services/authenticationService";

describe("createAuthMaterial + verifyCommit", () => {
  it("round-trips a valid commit", async () => {
    const { nonce, commitHash } = await createAuthMaterial();
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(commitHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyCommit(nonce, commitHash)).toBe(true);
  });

  it("rejects mismatched nonce", async () => {
    const { commitHash } = await createAuthMaterial();
    const other = await createAuthMaterial();
    expect(await verifyCommit(other.nonce, commitHash)).toBe(false);
  });

  it("rejects malformed input", async () => {
    expect(await verifyCommit("", "abc")).toBe(false);
    expect(await verifyCommit("not-hex", "0".repeat(64))).toBe(false);
  });
});

describe("deriveSAS", () => {
  it("produces a 6-digit code", async () => {
    const sas = await deriveSAS(
      "a".repeat(32),
      "b".repeat(32),
      true,
      "sha-256 AA",
      "sha-256 BB"
    );
    expect(sas).toMatch(/^\d{6}$/);
  });

  it("is deterministic for the same inputs", async () => {
    const a = await deriveSAS("1".repeat(32), "2".repeat(32), true, null, null);
    const b = await deriveSAS("1".repeat(32), "2".repeat(32), true, null, null);
    expect(a).toBe(b);
  });

  it("swaps order based on initiator flag", async () => {
    const asInit = await deriveSAS(
      "1".repeat(32),
      "2".repeat(32),
      true,
      null,
      null
    );
    const asResp = await deriveSAS(
      "1".repeat(32),
      "2".repeat(32),
      false,
      null,
      null
    );
    // Different ordering of nonces should generally yield different SAS
    // (extremely unlikely to collide for these fixed inputs)
    expect(asInit).not.toBe(asResp);
  });
});

describe("message type guards", () => {
  it("validates auth-commit", () => {
    expect(
      isAuthCommitMessage({ type: "auth-commit", hash: "a".repeat(64) })
    ).toBe(true);
    expect(isAuthCommitMessage({ type: "auth-commit", hash: "short" })).toBe(
      false
    );
    expect(isAuthCommitMessage(null)).toBe(false);
  });

  it("validates auth-reveal", () => {
    expect(
      isAuthRevealMessage({ type: "auth-reveal", nonce: "b".repeat(32) })
    ).toBe(true);
    expect(isAuthRevealMessage({ type: "auth-reveal", nonce: "x" })).toBe(
      false
    );
  });

  it("validates confirm/reject", () => {
    expect(isAuthConfirmMessage({ type: "auth-confirm" })).toBe(true);
    expect(isAuthRejectMessage({ type: "auth-reject" })).toBe(true);
    expect(isAuthConfirmMessage({ type: "auth-reject" })).toBe(false);
  });
});
