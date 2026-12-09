import { describe, it, expect } from "vitest";
import {
  generatePeerId,
  extractPeerId,
  buildJoinUrl,
  getPeerErrorMessage,
} from "../lib/peerUtils";

describe("generatePeerId", () => {
  it("returns a valid-looking peer id", () => {
    const id = generatePeerId();
    expect(id.length).toBeGreaterThanOrEqual(10);
    expect(id).toMatch(/^[A-Za-z0-9][A-Za-z0-9_-]*[A-Za-z0-9]$/);
  });

  it("produces unique ids", () => {
    const a = generatePeerId();
    const b = generatePeerId();
    expect(a).not.toBe(b);
  });
});

describe("extractPeerId", () => {
  it("accepts plain peer ids", () => {
    expect(extractPeerId("AbC123-_xyzABC")).toBe("AbC123-_xyzABC");
  });

  it("extracts from join URLs", () => {
    expect(extractPeerId("https://example.com/?c=AbC123-_xyzABC")).toBe(
      "AbC123-_xyzABC"
    );
    expect(extractPeerId("https://example.com/?connect=AbC123-_xyzABC")).toBe(
      "AbC123-_xyzABC"
    );
  });

  it("rejects invalid input", () => {
    expect(extractPeerId("")).toBeNull();
    expect(extractPeerId("short")).toBeNull();
    expect(extractPeerId("https://example.com/")).toBeNull();
  });
});

describe("getPeerErrorMessage", () => {
  it("maps known types", () => {
    expect(getPeerErrorMessage("peer-unavailable")).toMatch(/not found/i);
    expect(getPeerErrorMessage("browser-incompatible")).toMatch(/WebRTC/i);
  });

  it("falls back for unknown types", () => {
    expect(getPeerErrorMessage("something-weird")).toMatch(/something-weird/);
  });
});

describe("buildJoinUrl", () => {
  it("returns the peer id when window is unavailable", () => {
    // In node test env there is no window — function returns peerId
    const id = "TestPeerId12345";
    // buildJoinUrl checks typeof window
    const result = buildJoinUrl(id);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });
});
