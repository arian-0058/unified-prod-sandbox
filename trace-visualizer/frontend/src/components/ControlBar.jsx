import React, { useState } from "react";
import {
  Activity,
  Check,
  Clock,
  Copy,
  Database,
  Flame,
  Loader2,
  Play,
  ShieldAlert
} from "lucide-react";

const SCENARIOS = [
  {
    id: "normal",
    label: "Normal (Cache-Aside)",
    desc: "Redis first -> MariaDB on MISS",
    icon: Play,
    accent: "hover:border-emerald-400/60 hover:bg-emerald-500/10 text-emerald-300"
  },
  {
    id: "force_db",
    label: "Force DB",
    desc: "Bypass Redis, query MariaDB",
    icon: Database,
    accent: "hover:border-cyan-400/60 hover:bg-cyan-500/10 text-cyan-300"
  },
  {
    id: "burst",
    label: "Burst Test (429)",
    desc: "15 parallel reqs -> Nginx limit",
    icon: Flame,
    accent: "hover:border-amber-400/60 hover:bg-amber-500/10 text-amber-300"
  },
  {
    id: "slow",
    label: "Slow Timeout (504)",
    desc: "6.5s Flask delay > 5s Nginx timeout",
    icon: Clock,
    accent: "hover:border-rose-400/60 hover:bg-rose-500/10 text-rose-300"
  }
];

export default function ControlBar({ onRunScenario, loadingScenario, traceData }) {
  const [copied, setCopied] = useState(false);

  const handleCopyTraceId = async () => {
    if (!traceData?.trace_id) return;
    try {
      await navigator.clipboard.writeText(traceData.trace_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const isError = traceData?.overall_status === "error";
  const isMiss = traceData?.cache_status === "MISS";

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg backdrop-blur">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Scenario Trigger Buttons */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {SCENARIOS.map((item) => {
            const Icon = item.icon;
            const isRunning = loadingScenario === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={Boolean(loadingScenario)}
                onClick={() => onRunScenario(item.id)}
                className={`group flex items-center gap-3 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${item.accent}`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-900 ring-1 ring-slate-800">
                  {isRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-100">{item.label}</div>
                  <div className="truncate text-[11px] text-slate-400">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Last Trace Telemetry Summary */}
        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-800 pt-3 lg:border-t-0 lg:pt-0">
          {traceData ? (
            <>
              <button
                type="button"
                onClick={handleCopyTraceId}
                title="Copy X-Trace-ID for Grafana / Loki"
                className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-cyan-300 transition hover:border-cyan-500/60"
              >
                <span className="text-slate-500">X-Trace-ID:</span>
                <span>{traceData.trace_id}</span>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold ${
                  isError
                    ? "border border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : isMiss
                      ? "border border-amber-500/40 bg-amber-500/15 text-amber-300"
                      : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {isError ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                {traceData.http_status ? `HTTP ${traceData.http_status}` : "CONN ERR"}
                {traceData.cache_status && traceData.cache_status !== "NONE"
                  ? ` · ${traceData.cache_status}`
                  : ""}
              </span>

              <span className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-300">
                {traceData.total_latency_ms} ms
              </span>

              {traceData.burst_stats && (
                <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-xs text-amber-300">
                  200: {traceData.burst_stats.succeeded_200} | 429:{" "}
                  {traceData.burst_stats.rate_limited_429}
                </span>
              )}
            </>
          ) : (
            <span className="font-mono text-xs text-slate-500">
              Select a scenario to send a live traced probe
            </span>
          )}
        </div>
      </div>

      {traceData?.summary && (
        <div
          className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
            isError
              ? "border-rose-500/30 bg-rose-950/30 text-rose-200"
              : "border-slate-800 bg-slate-950/60 text-slate-300"
          }`}
        >
          {traceData.summary}
        </div>
      )}
    </div>
  );
}