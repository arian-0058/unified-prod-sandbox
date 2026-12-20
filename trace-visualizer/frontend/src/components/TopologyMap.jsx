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
      return "#334155";
    default:
      return "#475569";
  }
}

function getNodeBorderClass(status, isSelected) {
  const ring = isSelected ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-950" : "";
  switch (status) {
    case "ok":
      return `border-emerald-500/70 bg-emerald-950/30 ${ring}`;
    case "error":
      return `border-rose-500 bg-rose-950/40 shadow-[0_0_24px_rgba(244,63,94,0.35)] ${ring}`;
    case "skipped":
      return `border-slate-800 bg-slate-900/40 opacity-45 ${ring}`;
    default:
      return `border-slate-700 bg-slate-900/80 ${ring}`;
  }
}

function buildPacketSequence(traceData) {
  if (!traceData) return null;

  const { http_status: code, cache_status: cache, overall_status: status } = traceData;
  const nodesMap = Object.fromEntries((traceData.nodes || []).map((n) => [n.id, n]));
  const c = NODE_COORDS;

  // Connection Refused / Timeout (Client -> Nginx)
  if (!code && status === "error") {
    return {
      color: "#f43f5e",
      stopWithPulse: true,
      points: [
        c.client,
        { x: (c.client.x + c.nginx.x) / 2, y: c.client.y }
      ]
    };
  }

  // 429 Rate Limited at Nginx
  if (code === 429) {
    return {
      color: "#f43f5e",
      stopWithPulse: true,
      points: [c.client, c.nginx]
    };
  }

  // 502 / 504 / 500 at Nginx -> Flask or Flask
  if (code === 502 || code === 504 || code === 500) {
    const endPoint =
      code === 502 ? { x: (c.nginx.x + c.flask.x) / 2, y: c.nginx.y } : c.flask;
    return {
      color: "#f43f5e",
      stopWithPulse: true,
      points: [c.client, c.nginx, endPoint]
    };
  }

  // 503 Dependency Error (Redis or MariaDB)
  if (code === 503) {
    if (nodesMap.redis?.status === "error") {
      return {
        color: "#f43f5e",
        stopWithPulse: true,
        points: [c.client, c.nginx, c.flask, c.redis]
      };
    }
    return {
      color: "#f43f5e",
      stopWithPulse: true,
      points: [c.client, c.nginx, c.flask, c.redis, c.flask, c.mariadb]
    };
  }

  // Healthy 200 OK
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

  // force_db (BYPASS)
  return {
    color: "#10b981",
    stopWithPulse: false,
    points: [c.client, c.nginx, c.flask, c.mariadb, c.flask, c.nginx, c.client]
  };
}

export default function TopologyMap({ traceData, runKey, selectedNodeId, onSelectNode }) {
  const nodesMap = useMemo(() => {
    const defaults = {
      client: { id: "client", label: "Client (Probe)", status: "idle", latency_ms: null },
      nginx: { id: "nginx", label: "Nginx (:80)", status: "idle", latency_ms: null },
      flask: { id: "flask", label: "Flask (:5000)", status: "idle", latency_ms: null },
      redis: { id: "redis", label: "Redis (:6379)", status: "idle", latency_ms: null },
      mariadb: { id: "mariadb", label: "MariaDB (:3306)", status: "idle", latency_ms: null }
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
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">
            Live Request Topology & Network Isolation
          </h2>
          <p className="text-xs text-slate-400">
            Click any node to inspect live telemetry headers & SRE interview notes
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-mono text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> HIT / Healthy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Cache MISS
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Fault / Blocked
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <div className="relative min-w-[880px]">
          <svg viewBox="0 0 900 370" className="h-[360px] w-full select-none">
            <defs>
              <filter id="packetGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* frontend-net dashed zone */}
            <rect
              x="220"
              y="38"
              width="405"
              height="294"
              rx="14"
              fill="rgba(14, 165, 233, 0.04)"
              stroke="#0284c7"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            <text x="236" y="60" fill="#38bdf8" fontSize="11" fontFamily="monospace" fontWeight="600">
              frontend-net (bridge)
            </text>

            {/* backend-net (internal: true) dashed zone */}
            <rect
              x="660"
              y="38"
              width="225"
              height="294"
              rx="14"
              fill="rgba(168, 85, 247, 0.04)"
              stroke="#9333ea"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            <text x="676" y="60" fill="#c084fc" fontSize="11" fontFamily="monospace" fontWeight="600">
              backend-net (internal: true)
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
                    strokeWidth={edge.status === "error" ? 3 : 2.5}
                    strokeDasharray={isDashed ? "5 5" : undefined}
                    opacity={edge.status === "skipped" ? 0.35 : 0.9}
                  />
                  {edge.label && (
                    <g transform={`translate(${midX}, ${midY - 14})`}>
                      <rect
                        x="-48"
                        y="-10"
                        width="96"
                        height="18"
                        rx="4"
                        fill="#0f172a"
                        stroke={stroke}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="2"
                        textAnchor="middle"
                        fill={edge.status === "error" ? "#fda4af" : "#cbd5e1"}
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Animated Glowing Packet */}
            {packet && (
              <g key={`pkt-${runKey}`}>
                <motion.circle
                  r="8"
                  fill={packet.color}
                  filter="url(#packetGlow)"
                  initial={{ cx: packet.points[0].x, cy: packet.points[0].y, opacity: 1 }}
                  animate={{
                    cx: packet.points.map((p) => p.x),
                    cy: packet.points.map((p) => p.y)
                  }}
                  transition={{
                    duration: packet.points.length * 0.32,
                    ease: "easeInOut"
                  }}
                />
                {packet.stopWithPulse && (
                  <motion.circle
                    cx={packet.points[packet.points.length - 1].x}
                    cy={packet.points[packet.points.length - 1].y}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.5"
                    initial={{ r: 8, opacity: 0 }}
                    animate={{ r: [10, 26], opacity: [0.9, 0] }}
                    transition={{
                      delay: packet.points.length * 0.3,
                      duration: 1.1,
                      repeat: Infinity,
                      ease: "easeOut"
                    }}
                  />
                )}
              </g>
            )}

            {/* Interactive Nodes via foreignObject */}
            {Object.entries(NODE_COORDS).map(([id, pos]) => {
              const node = nodesMap[id];
              const Icon = NODE_ICONS[id];
              const isError = node.status === "error";
              const isSelected = selectedNodeId === id;

              return (
                <foreignObject
                  key={id}
                  x={pos.x - 70}
                  y={pos.y - 44}
                  width="140"
                  height="88"
                >
                  <button
                    type="button"
                    onClick={() => onSelectNode(node)}
                    className={`flex h-full w-full flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-all hover:scale-[1.03] ${getNodeBorderClass(
                      node.status,
                      isSelected
                    )}`}
                  >
                    <div className="mb-1 flex items-center gap-1.5">
                      <Icon
                        className={`h-4 w-4 ${
                          isError
                            ? "text-rose-400"
                            : node.status === "ok"
                              ? "text-emerald-400"
                              : "text-slate-400"
                        }`}
                      />
                      <span className="text-xs font-semibold text-slate-100">{node.label}</span>
                    </div>

                    <div className="font-mono text-[11px] text-slate-300">
                      {node.latency_ms !== null && node.latency_ms !== undefined
                        ? `${node.latency_ms} ms`
                        : node.status === "skipped"
                          ? "skipped"
                          : "—"}
                    </div>

                    <span
                      className={`mt-1 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        isError
                          ? "bg-rose-500/20 text-rose-300"
                          : node.status === "ok"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {node.status}
                    </span>
                  </button>
                </foreignObject>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}