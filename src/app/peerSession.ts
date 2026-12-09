import Peer, { type DataConnection } from "peerjs";
import { generatePeerId, getPeerErrorMessage } from "../lib/peerUtils";
import { FALLBACK_STUN_SERVERS, CONNECT_TIMEOUT_MS, ROUTE_POLL_MS } from "../lib/constants";
import { getPeerConnection } from "../lib/peerjsAdapter";
import { getConnectionRoute } from "../lib/routeUtils";
import { getIceServers } from "../lib/turn";
import type { SessionContext } from "./sessionContext";
import {
  clearConnectTimeout,
  clearHandshakeTimeout,
  clearCompareTimeout,
  stopRoutePolling,
  setConnectionError,
  resetAuth,
  resetReceiving,
} from "./sessionHelpers";

export async function refreshIceServers(ctx: SessionContext): Promise<void> {
  try {
    const servers = await getIceServers();
    ctx.iceServersRef.current = servers;
    ctx.setTurnLoadError(null);
  } catch (err) {
    console.error(err);
    if (ctx.iceServersRef.current.length === 0) {
      ctx.setTurnLoadError(
        "Couldn't load relay (TURN) credentials. Direct connections still work, but devices on different networks may fail to connect."
      );
    }
  }
}

export function createPeer(ctx: SessionContext, forceRelay: boolean): void {
  if (ctx.peerRef.current) {
    ctx.peerRef.current.destroy();
  }

  const id = generatePeerId();
  const peer = new Peer(id, {
    debug: 1,
    config: {
      iceServers: [...ctx.iceServersRef.current, ...FALLBACK_STUN_SERVERS],
      iceTransportPolicy: forceRelay ? "relay" : "all",
    },
  });

  ctx.peerRef.current = peer;

  peer.on("open", (openedId: string) => {
    ctx.setMyId(openedId);
    ctx.setPeerStatus("connected");
    ctx.setPeerStatusText("Ready");
    ctx.log("Peer ready: " + openedId + (forceRelay ? " (RELAY MODE)" : ""));
  });

  peer.on("connection", (c: DataConnection) => {
    ctx.log("Incoming connection from " + c.peer);
    handleIncomingConnection(ctx, c);
  });

  peer.on("error", (err) => {
    console.error(err);
    const detail = getPeerErrorMessage(err.type);
    ctx.log("Peer error: " + err.type);

    if (err.type === "peer-unavailable") {
      setConnectionError(ctx, "Peer not found", detail);
    } else if (
      err.type === "network" ||
      err.type === "server-error" ||
      err.type === "socket-error" ||
      err.type === "socket-closed"
    ) {
      ctx.setPeerStatus("error");
      ctx.setPeerStatusText(detail);
      setConnectionError(ctx, "Connection failed", detail);
    } else {
      ctx.setPeerStatus("error");
      ctx.setPeerStatusText(detail);
    }
  });

  peer.on("disconnected", () => {
    ctx.setPeerStatus("connecting");
    ctx.setPeerStatusText("Reconnecting…");
    peer.reconnect();
  });
}

export function handleIncomingConnection(
  ctx: SessionContext,
  c: DataConnection
): void {
  const existing = ctx.connRef.current;
  const localId = ctx.peerRef.current?.id ?? "";
  if (existing?.open) {
    if (existing.peer === c.peer) {
      if (localId < c.peer) {
        ctx.log("Glare: keeping our outgoing");
        c.close();
        return;
      }
      ctx.log("Glare: accepting incoming");
      existing.close();
    } else {
      ctx.log("Already connected — rejecting");
      c.close();
      return;
    }
  }

  ctx.isOutgoingRef.current = false;
  setupConnection(ctx, c, ctx.relayForcedRef.current);
}

export function setupConnection(
  ctx: SessionContext,
  c: DataConnection,
  forceRelay: boolean
): void {
  if (ctx.connRef.current && ctx.connRef.current !== c) {
    ctx.connRef.current.close();
  }
  ctx.connRef.current = c;
  resetAuth(ctx);
  ctx.setConnErrorDetail(null);
  ctx.setIsRelay(false);
  ctx.setRelayForced(forceRelay);
  ctx.setRouteInfo(null);
  ctx.setFileSizeWarning(null);
  stopRoutePolling(ctx);

  clearConnectTimeout(ctx);
  ctx.connectTimeoutRef.current = setTimeout(() => {
    if (ctx.connRef.current === c && !c.open) {
      ctx.log("Connection timed out");
      c.close();

      if (!forceRelay && !ctx.relayForcedRef.current) {
        ctx.log("Retrying with forced TURN relay…");
        void retryWithForcedRelay(ctx, c.peer);
        return;
      }

      setConnectionError(
        ctx,
        "Connection timed out",
        "Could not establish a connection within 12 seconds. The other device may be offline, behind a strict firewall, or the peer ID is incorrect."
      );
      ctx.connRef.current = null;
    }
  }, CONNECT_TIMEOUT_MS);

  c.on("open", () => {
    if (ctx.connRef.current !== c) return;
    clearConnectTimeout(ctx);
    ctx.setConnStatus("connected");
    ctx.setConnStatusText(
      forceRelay ? "Connected via relay" : "Connected — verify codes"
    );
    ctx.setConnErrorDetail(null);
    ctx.log(
      "Data channel open with " + c.peer + (forceRelay ? " (RELAY)" : "")
    );
    void ctx.startAuthentication(c);
    startRoutePolling(ctx, c);
  });

  c.on("data", (data: unknown) => {
    if (ctx.connRef.current !== c) return;
    ctx.handleIncoming(data);
  });

  c.on("close", () => {
    if (ctx.connRef.current !== c) return;
    clearConnectTimeout(ctx);
    clearHandshakeTimeout(ctx);
    clearCompareTimeout(ctx);
    stopRoutePolling(ctx);
    const phase = ctx.authPhaseRef.current;
    if (phase === "committed" || phase === "revealed" || phase === "compare") {
      setConnectionError(
        ctx,
        "Connection closed",
        "The connection was closed before verification finished. The other device may have left or lost network."
      );
    } else {
      ctx.setConnStatus("error");
      ctx.setConnStatusText("Connection closed");
      ctx.setConnErrorDetail(
        "The other device disconnected or the network link was lost."
      );
    }
    ctx.log("Connection closed");
    resetAuth(ctx);
    resetReceiving(ctx);
    ctx.setIsRelay(false);
    ctx.setRelayForced(false);
    ctx.setRouteInfo(null);
    ctx.connRef.current = null;
  });

  c.on("error", (err) => {
    if (ctx.connRef.current !== c) return;
    clearConnectTimeout(ctx);
    clearHandshakeTimeout(ctx);
    clearCompareTimeout(ctx);
    const message = err instanceof Error ? err.message : String(err);
    ctx.log("Connection error: " + message);

    if (!forceRelay && !ctx.relayForcedRef.current) {
      ctx.log("Error on direct path – retrying with forced TURN…");
      c.close();
      void retryWithForcedRelay(ctx, c.peer);
      return;
    }

    setConnectionError(
      ctx,
      "Connection error",
      message ||
        "An unexpected error occurred while establishing the data channel."
    );
  });
}

export function startRoutePolling(
  ctx: SessionContext,
  c: DataConnection
): void {
  stopRoutePolling(ctx);

  const poll = async () => {
    if (ctx.connRef.current !== c) {
      stopRoutePolling(ctx);
      return;
    }
    const pc = getPeerConnection(c);
    if (!pc) return;

    const info = await getConnectionRoute(pc);
    if (ctx.connRef.current !== c) return;

    if (info) {
      ctx.setRouteInfo(info);
      const usingRelay = info.kind === "relay" || ctx.relayForcedRef.current;
      ctx.setIsRelay(usingRelay);
    } else if (ctx.relayForcedRef.current) {
      ctx.setIsRelay(true);
      ctx.setRouteInfo({
        kind: "relay",
        localType: "relay",
        remoteType: "unknown",
        protocol: "udp",
        relayProtocol: null,
        rttMs: null,
      });
    }
  };

  void poll();
  ctx.routePollRef.current = setInterval(() => void poll(), ROUTE_POLL_MS);
}

export async function retryWithForcedRelay(
  ctx: SessionContext,
  targetId: string
): Promise<void> {
  if (!ctx.peerRef.current) return;

  ctx.setRelayForced(true);
  ctx.setConnStatus("connecting");
  ctx.setConnStatusText("Connecting via relay…");
  ctx.setConnErrorDetail(null);
  ctx.log("Forcing TURN relay for " + targetId);

  await refreshIceServers(ctx);
  createPeer(ctx, true);

  const checkReady = setInterval(() => {
    if (ctx.peerRef.current && ctx.peerRef.current.id) {
      clearInterval(checkReady);
      const c = ctx.peerRef.current.connect(targetId, { reliable: true });
      setupConnection(ctx, c, true);
    }
  }, 200);
}

export async function connectToPeer(
  ctx: SessionContext,
  targetId: string
): Promise<void> {
  if (!targetId || !ctx.peerRef.current) return;

  if (ctx.peerRef.current.id === targetId) {
    setConnectionError(
      ctx,
      "Invalid peer",
      "You cannot connect to your own peer ID."
    );
    return;
  }

  if (ctx.connRef.current?.open) {
    ctx.log("Already connected — closing previous");
    ctx.connRef.current.close();
  }

  ctx.isOutgoingRef.current = true;
  ctx.setConnStatus("connecting");
  ctx.setConnStatusText("Connecting…");
  ctx.setConnErrorDetail(null);
  ctx.setRemoteId(targetId);
  ctx.log("Connecting to " + targetId);

  const c = ctx.peerRef.current.connect(targetId, { reliable: true });
  setupConnection(ctx, c, ctx.relayForcedRef.current);
}
