import { describe, it, expect } from "vitest";
import { formatBytes, formatSpeed } from "../lib/formatUtils";

describe("formatBytes", () => {
  it("formats zero and small values", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(500)).toBe("500 B");
  });

  it("formats KB and MB", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
  });

  it("handles invalid input", () => {
    expect(formatBytes(NaN)).toBe("0 B");
    expect(formatBytes(-10)).toBe("0 B");
    expect(formatBytes(Infinity)).toBe("0 B");
  });
});

describe("formatSpeed", () => {
  it("formats speeds", () => {
    expect(formatSpeed(0)).toBe("0 B/s");
    expect(formatSpeed(500)).toBe("500 B/s");
    expect(formatSpeed(2048)).toBe("2.0 KB/s");
  });

  it("handles invalid input", () => {
    expect(formatSpeed(NaN)).toBe("0 B/s");
    expect(formatSpeed(-1)).toBe("0 B/s");
  });
});
