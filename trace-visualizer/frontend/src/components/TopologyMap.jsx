import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { Cpu, Database, Globe, HardDrive, Layers } from "lucide-react";

const NODE_COORDS = {
  client: { x: 95, y: 185 },
  nginx: { x: 315, y: 185 },
  flask: { x: 545, y: 185 },
  redis: { x: 785, y: 105 },
  mariadb: { x: 785, y: 265 }
};

const NODE_ICONS = {
  client: Globe,
  nginx: Layers,
  flask: Cpu,
  redis: HardDrive,
  mariadb: Database
};

const EDGE_PATHS = {
  "client-nginx": { x1: 165, y1: 185, x2: 245, y2: 185 },
  "nginx-flask": { x1: 385, y1: 185, x2: 475, y2: 185 },
  "flask-redis": { x1: 615, y1: 165, x2: 715, y2: 105 },
  "flask-mariadb": { x1: 615, y1: 205, x2: 715, y2: 265 }
};

function getStrokeColor(status) {
  switch (status) {
    case "ok":
      return "#10b981";
    case "miss":
      return "#f59e0b";
    case "error":
      return "#f43f5e";
    case "skipped":
      return "#27272a";
    default:
      return "#3f3f46";
  }
}

function getTopBarColor(status) {
  switch (status) {
    case "ok":
      return "bg-emerald-500";
    case "error":
      return "bg-rose-500";
    case "skipped":
      return "bg-zinc-800";
    default:
      return "bg-zinc-700";
  }
}

function getNodeCardClass(status, isSelected) {
  const selected = isSelected ? "ring-1 ring-zinc-200 border-zinc-400" : "";
  switch (status) {
    case "ok":
      return `border-zinc-700 bg-[#131317] ${selected}`;
    case "error":
      return `border-rose-500/80 bg-[#1a1114] ${selected}`;
    case "skipped":
      return `border-zinc-800/80 bg-[#101013] opacity-45 ${selected}`;
    default:
      return `border-zinc-800 bg-[#131317] ${selected}`;
  }
}

function buildPacketSequence(traceData) {
  if (!traceData) return null;

  const { http_status: code, cache_status: cache, overall_status: status } = traceData;
  const nodesMap = Object.fromEntries((traceData.nodes || []).map((n) => [n.id, n]));
  const c = NODE_COORDS;

  if (!code && status === "error") {
    return {
      color: "#f43f5e",
      stopWithPulse: true,
      points: [c.client, { x: (c.client.x + c.nginx.x) / 2, y: c.client.y }]
    };
  }
  if (code === 429) {
    return { color: "#f43f5e", stopWithPulse: true, points: [c.client, c.nginx] };
  }
  if (code === 502 || code === 504 || code === 500) {
    const endPoint =
      code === 502 ? { x: (c.nginx.x + c.flask.x) / 2, y: c.nginx.y } : c.flask;
    return { color: "#f43f5e", stopWithPulse: true, points: [c.client, c.nginx, endPoint] };
  }
  if (code === 503) {
    if (nodesMap.redis?.status === "error") {
      return { color: "#f43f5e", stopWithPulse: true, points: [c.client, c.nginx, c.flask, c.redis] };
    }
    return {
      color: "#f43f5e",
      stopWithPulse: true,
      points: [c.client, c.nginx, c.flask, c.redis, c.flask, c.mariadb]
    };
  }
  if (cache === "HIT") {
    return {
      color: "#10b981",
      stopWithPulse: false,
      points: [c.client, c.nginx, c.flask, c.redis, c.flask, c.nginx, c.client]
    };
  }
  if (cache === "MISS") {
    return {
      color: "#f59e0b",
      stopWithPulse: false,
      points: [c.client, c.nginx, c.flask, c.redis, c.flask, c.mariadb, c.flask, c.nginx, c.client]
    };
  }
  return {
    color: "#10b981",
    stopWithPulse: false,
    points: [c.client, c.nginx, c.flask, c.mariadb, c.flask, c.nginx, c.client]
  };
}

export default function TopologyMap({ traceData, runKey, selectedNodeId, onSelectNode, t }) {
  const nodesMap = useMemo(() => {
    const defaults = {
      client: { id: "client", label: "Client (Probe)", status: "idle", latency_ms: null },
      nginx: { id: "nginx", label: "Nginx :80", status: "idle", latency_ms: null },
      flask: { id: "flask", label: "Flask :5000", status: "idle", latency_ms: null },
      redis: { id: "redis", label: "Redis :6379", status: "idle", latency_ms: null },
      mariadb: { id: "mariadb", label: "MariaDB :3306", status: "idle", latency_ms: null }
    };
    if (!traceData?.nodes) return defaults;
    const map = { ...defaults };
    traceData.nodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [traceData]);

  const edgesMap = useMemo(() => {
    const map = {};
    (traceData?.edges || []).forEach((e) => {
      map[e.id] = e;
    });
    return map;
  }, [traceData]);

  const packet = useMemo(() => buildPacketSequence(traceData), [traceData]);

  return (
    <section className="overflow-hidden rounded-lg border border-zinc-800 bg-[#111114]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">{t.topologyTitle}</h2>
          <p className="mt-0.5 text-xs text-zinc-400">{t.topologySubtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> {t.legend.healthy}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> {t.legend.miss}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> {t.legend.fault}
          </span>
        </div>
      </div>

      {/* Network diagram always LTR so request flow stays intuitive */}
      <div className="topology-grid relative w-full overflow-x-auto" dir="ltr">
        <div className="relative min-w-[880px] py-2">
          <svg viewBox="0 0 900 365" className="h-[355px] w-full select-none">
            {/* frontend-net zone */}
            <rect
              x="220"
              y="36"
              width="405"
              height="294"
              rx="8"
              fill="rgba(255, 255, 255, 0.015)"
              stroke="#3f3f46"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text x="234" y="56" fill="#a1a1aa" fontSize="11" fontFamily="JetBrains Mono, monospace">
              frontend-net · bridge
            </text>

            {/* backend-net zone */}
            <rect
              x="660"
              y="36"
              width="225"
              height="294"
              rx="8"
              fill="rgba(255, 255, 255, 0.015)"
              stroke="#52525b"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text x="674" y="56" fill="#a1a1aa" fontSize="11" fontFamily="JetBrains Mono, monospace">
              backend-net · internal
            </text>

            {/* Edges */}
            {Object.entries(EDGE_PATHS).map(([edgeId, coords]) => {
              const edge = edgesMap[edgeId] || { status: "idle", label: "" };
              const stroke = getStrokeColor(edge.status);
              const midX = (coords.x1 + coords.x2) / 2;
              const midY = (coords.y1 + coords.y2) / 2;
              const isDashed = edge.status === "skipped" || edge.status === "idle";

              return (
                <g key={edgeId}>
                  <line
                    x1={coords.x1}
                    y1={coords.y1}
                    x2={coords.x2}
                    y2={coords.y2}
                    stroke={stroke}
                    strokeWidth={edge.status === "error" ? 2.5 : 2}
                    strokeDasharray={isDashed ? "4 4" : undefined}
                    opacity={edge.status === "skipped" ? 0.35 : 0.9}
                  />
                  {edge.label && (
                    <g transform={`translate(${midX}, ${midY - 14})`}>
                      <rect
                        x="-46"
                        y="-9"
                        width="92"
                        height="18"
                        rx="3"
                        fill="#09090b"
                        stroke={edge.status === "error" ? "#f43f5e" : "#27272a"}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fill={edge.status === "error" ? "#fda4af" : "#d4d4d8"}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Animated Packet */}
            {packet && (
              <g key={`pkt-${runKey}`}>
                <motion.circle
                  r="6"
                  fill={packet.color}
                  initial={{ cx: packet.points[0].x, cy: packet.points[0].y, opacity: 1 }}
                  animate={{
                    cx: packet.points.map((p) => p.x),
                    cy: packet.points.map((p) => p.y)
                  }}
                  transition={{
                    duration: packet.points.length * 0.3,
                    ease: "easeInOut"
                  }}
                />
                {packet.stopWithPulse && (
                  <motion.circle
                    cx={packet.points[packet.points.length - 1].x}
                    cy={packet.points[packet.points.length - 1].y}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2"
                    initial={{ r: 6, opacity: 0 }}
                    animate={{ r: [8, 22], opacity: [0.85, 0] }}
                    transition={{
                      delay: packet.points.length * 0.28,
                      duration: 1.1,
                      repeat: Infinity,
                      ease: "easeOut"
                    }}
                  />
                )}
              </g>
            )}

            {/* Nodes */}
            {Object.entries(NODE_COORDS).map(([id, pos]) => {
              const node = nodesMap[id];
              const Icon = NODE_ICONS[id];
              const isError = node.status === "error";
              const isSelected = selectedNodeId === id;

              return (
                <foreignObject key={id} x={pos.x - 70} y={pos.y - 44} width="140" height="88">
                  <button
                    type="button"
                    onClick={() => onSelectNode(node)}
                    className={`relative flex h-full w-full flex-col justify-between overflow-hidden rounded-md border px-3 py-2.5 text-left transition-colors hover:border-zinc-500 ${getNodeCardClass(
                      node.status,
                      isSelected
                    )}`}
                  >
                    <span className={`absolute inset-x-0 top-0 h-0.5 ${getTopBarColor(node.status)}`} />

                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-zinc-100">
                        {node.label.replace(/[()]/g, "")}
                      </span>
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isError
                            ? "text-rose-400"
                            : node.status === "ok"
                              ? "text-emerald-400"
                              : "text-zinc-500"
                        }`}
                      />
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-xs tabular-nums text-zinc-200">
                        {node.latency_ms !== null && node.latency_ms !== undefined
                          ? `${node.latency_ms} ms`
                          : "—"}
                      </span>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-wider ${
                          isError
                            ? "text-rose-400"
                            : node.status === "ok"
                              ? "text-emerald-400"
                              : "text-zinc-500"
                        }`}
                      >
                        {node.status}
                      </span>
                    </div>
                  </button>
                </foreignObject>
              );
            })}
          </svg>
        </div>
      </div>
    </section>
  );
}