import type { ConnStatus, RouteInfo } from "../types/peer";

interface ConnectionStatusProps {
  connStatus: ConnStatus;
  connStatusText: string;
  connErrorDetail: string | null;
  routeInfo: RouteInfo | null;
  isRelay: boolean;
  isVerified: boolean;
}

function routeLabel(info: RouteInfo | null, isRelay: boolean): {
  className: string;
  label: string;
  detail: string;
  note: string;
} | null {
  if (!info && !isRelay) return null;

  if (!info && isRelay) {
    return {
      className: "bg-amber-50 text-amber-800",
      label: "Relay (TURN)",
      detail: "",
      note: "Traffic goes through a relay server.",
    };
  }

  if (!info) return null;

  const tech = [
    info.localType,
    "→",
    info.remoteType,
    info.protocol.toUpperCase(),
    info.rttMs != null ? `${info.rttMs} ms` : null,
  ]
    .filter(Boolean)
    .join(" ");

  if (info.kind === "direct-lan") {
    return {
      className: "bg-emerald-50 text-emerald-800",
      label: "Direct (LAN)",
      detail: tech,
      note: "Devices are on the same local network.",
    };
  }
  if (info.kind === "direct-nat") {
    return {
      className: "bg-sky-50 text-sky-800",
      label: "Direct (NAT)",
      detail: tech,
      note: "Peer-to-peer after NAT traversal.",
    };
  }
  const proto = info.relayProtocol
    ? info.relayProtocol.toUpperCase()
    : info.protocol.toUpperCase();
  return {
    className: "bg-amber-50 text-amber-800",
    label: `Relay (TURN, ${proto})`,
    detail: tech,
    note: "Traffic goes through a relay server. Speed is limited by that server.",
  };
}

export function ConnectionStatus({
  connStatus,
  connStatusText,
  connErrorDetail,
  routeInfo,
  isRelay,
  isVerified,
}: ConnectionStatusProps) {
  if (!connStatus) return null;

  const badge = routeLabel(routeInfo, isRelay);

  return (
    <div className="w-full space-y-2" role="status" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
            connStatus === "connected"
              ? isVerified
                ? "bg-emerald-100 text-emerald-800"
                : "bg-sky-100 text-sky-800"
              : connStatus === "error"
                ? "bg-red-100 text-red-800"
                : "bg-neutral-100 text-neutral-700"
          }`}
        >
          {connStatusText || connStatus}
        </span>
        {badge && (
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
            title={badge.note}
          >
            {badge.label}
          </span>
        )}
      </div>
      {connErrorDetail && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] leading-relaxed text-red-900">
          {connErrorDetail}
        </p>
      )}
      {badge?.detail && (
        <p className="text-[11px] text-neutral-400 font-mono">{badge.detail}</p>
      )}
    </div>
  );
}
