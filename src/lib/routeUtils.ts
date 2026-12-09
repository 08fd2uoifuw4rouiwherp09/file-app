import type { RouteInfo, RouteKind } from "../types/peer";

/**
 * Determine the SELECTED ICE candidate pair and classify the route.
 * Never returns IP addresses — only types, protocol, relayProtocol, RTT.
 */
export async function getConnectionRoute(
  pc: RTCPeerConnection
): Promise<RouteInfo | null> {
  try {
    const report = await pc.getStats();
    let selectedPairId: string | null = null;

    // Prefer transport.selectedCandidatePairId (Chrome / modern)
    report.forEach((stat) => {
      const s = stat as RTCStats & { selectedCandidatePairId?: string };
      if (stat.type === "transport" && s.selectedCandidatePairId) {
        selectedPairId = s.selectedCandidatePairId;
      }
    });

    // Fallback: nominated + succeeded (older Firefox)
    if (!selectedPairId) {
      report.forEach((stat) => {
        const s = stat as RTCStats & {
          nominated?: boolean;
          state?: string;
        };
        if (
          stat.type === "candidate-pair" &&
          s.nominated === true &&
          s.state === "succeeded"
        ) {
          selectedPairId = stat.id;
        }
      });
    }

    if (!selectedPairId) return null;

    const pair = report.get(selectedPairId) as
      | (RTCStats & {
          localCandidateId?: string;
          remoteCandidateId?: string;
          currentRoundTripTime?: number;
        })
      | undefined;
    if (!pair || pair.type !== "candidate-pair") return null;

    const local = report.get(pair.localCandidateId ?? "") as
      | (RTCStats & {
          candidateType?: string;
          protocol?: string;
          relayProtocol?: string;
        })
      | undefined;
    const remote = report.get(pair.remoteCandidateId ?? "") as
      | (RTCStats & { candidateType?: string; protocol?: string })
      | undefined;
    if (!local || !remote) return null;

    const localType: string = local.candidateType || "unknown";
    const remoteType: string = remote.candidateType || "unknown";
    const protocol: string = (
      local.protocol ||
      remote.protocol ||
      "udp"
    ).toLowerCase();
    const relayProtocol: string | null = local.relayProtocol
      ? String(local.relayProtocol).toLowerCase()
      : null;

    const isRelay = localType === "relay" || remoteType === "relay";
    let kind: RouteKind;
    if (isRelay) {
      kind = "relay";
    } else if (localType === "host" && remoteType === "host") {
      kind = "direct-lan";
    } else {
      kind = "direct-nat";
    }

    let rttMs: number | null = null;
    if (typeof pair.currentRoundTripTime === "number") {
      rttMs = Math.round(pair.currentRoundTripTime * 1000);
    }

    return { kind, localType, remoteType, protocol, relayProtocol, rttMs };
  } catch {
    return null;
  }
}
