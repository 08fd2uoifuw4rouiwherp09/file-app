/**
 * Vercel serverless function that proxies Metered.ca TURN credentials.
 * Never exposes the API key to the client.
 */

interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

interface ErrorBody {
  error: string;
}

type Res = {
  status: (code: number) => { json: (body: unknown) => void };
  setHeader?: (name: string, value: string) => void;
};

function sendJson(res: Res, status: number, body: unknown): void {
  res.status(status).json(body);
}

function isValidUrlEntry(urls: unknown): boolean {
  const list = Array.isArray(urls) ? urls : [urls];
  if (list.length === 0) return false;
  for (const u of list) {
    if (typeof u !== "string" || u.length === 0 || u.length > 512) return false;
    // Only allow stun:/turn:/turns: schemes
    if (!/^(stun|turn|turns):/i.test(u)) return false;
  }
  return true;
}

function isValidIceServer(entry: unknown): entry is IceServer {
  if (typeof entry !== "object" || entry === null) return false;
  const e = entry as Record<string, unknown>;
  if (!isValidUrlEntry(e.urls)) return false;
  if (e.username !== undefined && typeof e.username !== "string") return false;
  if (e.credential !== undefined && typeof e.credential !== "string") return false;
  return true;
}

export default async function handler(
  req: { method?: string },
  res: Res
): Promise<void> {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" } satisfies ErrorBody);
    return;
  }

  const domain = process.env.METERED_DOMAIN;
  const apiKey = process.env.METERED_API_KEY;

  if (!domain || !apiKey) {
    console.error("Missing environment variables", {
      domainExists: Boolean(domain),
      apiKeyExists: Boolean(apiKey),
    });
    sendJson(res, 500, {
      error: "Server configuration error",
    } satisfies ErrorBody);
    return;
  }

  if (
    typeof domain !== "string" ||
    domain.includes("/") ||
    domain.includes(" ") ||
    domain.length > 253 ||
    !/^[a-z0-9.-]+$/i.test(domain)
  ) {
    console.error("Invalid METERED_DOMAIN format");
    sendJson(res, 500, {
      error: "Server configuration error",
    } satisfies ErrorBody);
    return;
  }

  const url = `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      console.error("Metered API request failed", { status: response.status });
      sendJson(res, 502, {
        error: "Upstream TURN service unavailable",
      } satisfies ErrorBody);
      return;
    }

    // Guard against unexpectedly large responses
    const contentLength = response.headers.get("content-length");
    if (contentLength && Number(contentLength) > 64_000) {
      console.error("Metered response too large");
      sendJson(res, 502, {
        error: "Invalid response from TURN service",
      } satisfies ErrorBody);
      return;
    }

    const text = await response.text();
    if (text.length > 64_000) {
      console.error("Metered response body too large");
      sendJson(res, 502, {
        error: "Invalid response from TURN service",
      } satisfies ErrorBody);
      return;
    }

    let iceServers: unknown;
    try {
      iceServers = JSON.parse(text);
    } catch {
      console.error("Metered response was not valid JSON");
      sendJson(res, 502, {
        error: "Invalid response from TURN service",
      } satisfies ErrorBody);
      return;
    }

    if (!Array.isArray(iceServers) || iceServers.length === 0) {
      console.error("Metered response was not a non-empty array");
      sendJson(res, 502, {
        error: "Invalid response from TURN service",
      } satisfies ErrorBody);
      return;
    }

    if (iceServers.length > 32) {
      console.error("Too many ICE servers in response");
      sendJson(res, 502, {
        error: "Invalid response from TURN service",
      } satisfies ErrorBody);
      return;
    }

    for (const entry of iceServers) {
      if (!isValidIceServer(entry)) {
        console.error("Malformed ICE server entry from Metered");
        sendJson(res, 502, {
          error: "Invalid response from TURN service",
        } satisfies ErrorBody);
        return;
      }
    }

    // Credentials are short-lived; do not cache at the edge
    if (typeof res.setHeader === "function") {
      res.setHeader("Cache-Control", "no-store");
    }

    sendJson(res, 200, iceServers as IceServer[]);
  } catch (error) {
    const isAbort =
      error instanceof DOMException && error.name === "AbortError";
    if (isAbort) {
      console.error("Metered API request timed out");
      sendJson(res, 504, {
        error: "TURN service request timed out",
      } satisfies ErrorBody);
      return;
    }

    console.error(
      "ICE API ERROR:",
      error instanceof Error ? error.message : "unknown"
    );
    sendJson(res, 500, {
      error: "Internal server error",
    } satisfies ErrorBody);
  } finally {
    clearTimeout(timeout);
  }
}
