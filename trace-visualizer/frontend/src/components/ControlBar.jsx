import React, { useState } from "react";
import { Check, Clock, Copy, Database, Flame, Loader2, Play } from "lucide-react";
import { getLocalizedSummary } from "../i18n.js";

const SCENARIO_META = [
  { id: "normal", icon: Play, dot: "bg-emerald-500" },
  { id: "force_db", icon: Database, dot: "bg-sky-500" },
  { id: "burst", icon: Flame, dot: "bg-amber-500" },
  { id: "slow", icon: Clock, dot: "bg-rose-500" }
];

export default function ControlBar({ onRunScenario, loadingScenario, traceData, lang, t }) {
  const [copied, setCopied] = useState(false);

  const handleCopyTraceId = async () => {
    if (!traceData?.trace_id) return;
    try {
      await navigator.clipboard.writeText(traceData.trace_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const isError = traceData?.overall_status === "error";
  const isMiss = traceData?.cache_status === "MISS";
  const summaryText = getLocalizedSummary(traceData, lang);

  return (
    <section className="rounded-lg border border-zinc-800 bg-[#111114]">
      {/* Scenario buttons row */}
      <div className="grid grid-cols-1 divide-y divide-zinc-800 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x lg:divide-zinc-800 rtl:lg:divide-x-reverse">
        {SCENARIO_META.map((item) => {
          const Icon = item.icon;
          const isRunning = loadingScenario === item.id;
          const text = t.scenarios[item.id];
          return (
            <button
              key={item.id}
              type="button"
              disabled={Boolean(loadingScenario)}
              onClick={() => onRunScenario(item.id)}
              className="group flex items-start gap-3 px-4 py-3.5 text-start transition-colors hover:bg-zinc-900/80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors group-hover:border-zinc-700 group-hover:text-zinc-100">
                {isRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-200" />
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-100">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dot}`} />
                  <span>{text.label}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{text.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Telemetry status strip */}
      <div className="flex flex-col gap-3 border-t border-zinc-800 bg-[#0c0c0f] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        {traceData ? (
          <>
            <p className={`text-xs leading-relaxed ${isError ? "text-rose-300" : "text-zinc-300"}`}>
              {summaryText}
            </p>

            <div className="flex flex-wrap items-center gap-2 shrink-0" dir="ltr">
              <button
                type="button"
                onClick={handleCopyTraceId}
                title="Copy X-Trace-ID"
                className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-600 hover:text-white"
              >
                <span className="text-zinc-500">ID</span>
                <span className="text-zinc-100">{traceData.trace_id}</span>
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3 text-zinc-500" />
                )}
              </button>

              <span
                className={`inline-flex items-center rounded border px-2 py-1 font-mono text-[11px] font-medium ${
                  isError
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                    : isMiss
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {traceData.http_status ? `HTTP ${traceData.http_status}` : "CONN ERR"}
                {traceData.cache_status && traceData.cache_status !== "NONE"
                  ? ` · ${traceData.cache_status}`
                  : ""}
              </span>

              <span className="rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] tabular-nums text-zinc-300">
                {traceData.total_latency_ms} ms
              </span>

              {traceData.burst_stats && (
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-[11px] tabular-nums text-amber-300">
                  200: {traceData.burst_stats.succeeded_200} / 429: {traceData.burst_stats.rate_limited_429}
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-500">{t.idleHint}</p>
        )}
      </div>
    </section>
  );
}