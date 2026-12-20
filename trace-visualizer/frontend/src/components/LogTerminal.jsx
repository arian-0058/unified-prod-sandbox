import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Terminal } from "lucide-react";

const HIGHLIGHT_REGEX = /(ERROR|502|504|429|503|refused|timeout)/gi;

function renderHighlightedLine(line) {
  const parts = line.split(HIGHLIGHT_REGEX);
  return parts.map((part, idx) => {
    if (HIGHLIGHT_REGEX.test(part)) {
      return (
        <span key={idx} className="rounded bg-rose-500/20 px-1 font-semibold text-rose-300">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function LogTerminal({ traceId, runKey, t }) {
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
      setErrorMsg(err.message);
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
    <section className="overflow-hidden rounded-lg border border-zinc-800 bg-[#0c0c0f]">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-[#111114] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <Terminal className="h-4 w-4 text-zinc-400" />
          <span className="text-xs font-semibold text-zinc-200">{t.logs.title}</span>
          {traceId && (
            <span
              dir="ltr"
              className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-300"
            >
              {`|= "${traceId}"`}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!traceId || loading}
          onClick={() => fetchLogs(traceId)}
          className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white disabled:opacity-40"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          {t.logs.refresh}
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto p-3 text-xs leading-relaxed">
        {!traceId ? (
          <div className="py-6 text-center text-zinc-500">{t.logs.emptyIdle}</div>
        ) : !lokiAvailable ? (
          <div className="flex items-center gap-2 rounded border border-amber-500/30 bg-amber-950/20 px-3 py-2.5 text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {t.logs.unavailable} {errorMsg ? `— ${errorMsg}` : ""}
            </span>
          </div>
        ) : loading && logs.length === 0 ? (
          <div className="py-6 text-center text-zinc-400">
            {t.logs.loading} <span className="font-mono text-zinc-200">{traceId}</span>...
          </div>
        ) : logs.length === 0 ? (
          <div className="py-6 text-center text-zinc-500">
            {t.logs.notIndexed} <span className="font-mono text-zinc-300">{traceId}</span>.{" "}
            {t.logs.notIndexedHint}
          </div>
        ) : (
          <div className="space-y-1 font-mono" dir="ltr">
            {logs.map((entry, index) => {
              const isNginx = entry.service === "nginx";
              return (
                <div
                  key={`${entry.timestamp_ns}-${index}`}
                  className="flex flex-col gap-1 rounded border border-zinc-900 bg-[#111114] px-2.5 py-1.5 sm:flex-row sm:items-start sm:gap-2.5"
                >
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      isNginx
                        ? "bg-sky-500/15 text-sky-300"
                        : "bg-violet-500/15 text-violet-300"
                    }`}
                  >
                    {entry.service}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-zinc-500">
                    {entry.timestamp?.split("T")[1]?.slice(0, 12) || ""}
                  </span>
                  <span className="break-all text-zinc-300">
                    {renderHighlightedLine(entry.line)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}