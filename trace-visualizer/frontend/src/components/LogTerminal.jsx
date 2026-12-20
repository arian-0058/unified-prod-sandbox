import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Terminal } from "lucide-react";

const HIGHLIGHT_REGEX = /(ERROR|502|504|429|503|refused|timeout)/gi;

function renderHighlightedLine(line) {
  const parts = line.split(HIGHLIGHT_REGEX);
  return parts.map((part, idx) => {
    if (HIGHLIGHT_REGEX.test(part)) {
      return (
        <span
          key={idx}
          className="rounded bg-rose-500/25 px-1 font-semibold text-rose-300"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function LogTerminal({ traceId, runKey }) {
  const [logs, setLogs] = useState([]);
  const [lokiAvailable, setLokiAvailable] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchLogs = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/logs/${encodeURIComponent(id)}`);
      const data = await resp.json();
      setLokiAvailable(Boolean(data.loki_available));
      setLogs(data.logs || []);
      setErrorMsg(data.error || null);
    } catch (err) {
      setLokiAvailable(false);
      setErrorMsg(`Failed to query backend log endpoint: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!traceId) return undefined;
    setLogs([]);
    const timer = setTimeout(() => {
      fetchLogs(traceId);
    }, 1500);
    return () => clearTimeout(timer);
  }, [traceId, runKey, fetchLogs]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/90 shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-emerald-400" />
          <span className="font-mono text-xs font-semibold text-slate-200">
            Live Loki Log Stream
          </span>
          {traceId && (
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-cyan-400">
              {`|= "${traceId}"`}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!traceId || loading}
          onClick={() => fetchLogs(traceId)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-300 transition hover:border-cyan-500/60 hover:text-cyan-300 disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto p-3 font-mono text-xs leading-relaxed">
        {!traceId ? (
          <div className="py-6 text-center text-slate-500">
            Run a trace to stream correlated Nginx & Flask logs from Loki (auto-fetches after 1.5s).
          </div>
        ) : !lokiAvailable ? (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2.5 text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Loki unavailable (graceful degradation active). {errorMsg || ""}
            </span>
          </div>
        ) : loading && logs.length === 0 ? (
          <div className="py-6 text-center text-slate-400">
            Querying Loki for trace_id={traceId}...
          </div>
        ) : logs.length === 0 ? (
          <div className="py-6 text-center text-slate-500">
            No log lines indexed yet for <span className="text-cyan-400">{traceId}</span>. Click
            Refresh in a moment (or verify container is running).
          </div>
        ) : (
          <div className="space-y-1.5">
            {logs.map((entry, index) => {
              const isNginx = entry.service === "nginx";
              return (
                <div
                  key={`${entry.timestamp_ns}-${index}`}
                  className="flex flex-col gap-1 rounded border border-slate-900 bg-slate-900/50 px-2.5 py-1.5 sm:flex-row sm:items-start sm:gap-2.5"
                >
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      isNginx
                        ? "bg-cyan-500/20 text-cyan-300"
                        : "bg-purple-500/20 text-purple-300"
                    }`}
                  >
                    {entry.service}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {entry.timestamp?.split("T")[1]?.slice(0, 12) || ""}
                  </span>
                  <span className="break-all text-slate-300">
                    {renderHighlightedLine(entry.line)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}