import type { RTCIceServer } from "../types/ice";

/**
 * Fetch TURN/STUN credentials from the backend API.
 * Throws on network failure, non-OK status, or malformed response.
 */
export async function getIceServers(
  timeoutMs = 10_000
): Promise<RTCIceServer[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch("/api/ice-servers", {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch ICE servers (HTTP ${response.status})`);
    }

    const data: unknown = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("ICE servers response is not an array");
    }

    // Basic structural validation
    for (const entry of data) {
      if (
        typeof entry !== "object" ||
        entry === null ||
        !("urls" in entry)
      ) {
        throw new Error("Invalid ICE server entry in response");
      }
    }

    return data as RTCIceServer[];
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("ICE servers request timed out");
    }
    throw err instanceof Error
      ? err
      : new Error("Failed to fetch ICE servers");
  } finally {
    clearTimeout(timer);
  }
}
