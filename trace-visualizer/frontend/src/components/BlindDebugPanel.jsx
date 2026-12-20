import React, { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronRight, Copy, Eye, EyeOff, Wrench } from "lucide-react";

export default function BlindDebugPanel({ debugHints, runKey }) {
  const [expanded, setExpanded] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  // Reset to collapsed (blind mode) whenever a new trace runs
  useEffect(() => {
    setExpanded(false);
    setCopiedIdx(null);
  }, [runKey]);

  if (!debugHints?.available) return null;

  const handleCopy = async (cmd, idx) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-950/15 shadow-lg">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-amber-500/5"
      >
        <div className="flex items-center gap-2.5">
          <Wrench className="h-4 w-4 text-amber-400" />
          <div>
            <div className="text-sm font-semibold text-amber-200">
              Blind Debug Challenge — Fault Detected
            </div>
            <div className="text-xs text-slate-400">
              Try diagnosing the broken layer first, then click to reveal SRE terminal commands.
            </div>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-xs text-amber-300">
          {expanded ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {expanded ? "Hide Hints" : "Reveal Hints"}
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-amber-500/20 px-4 py-3.5">
          <div>
            <div className="text-sm font-bold text-rose-300">{debugHints.title}</div>
            <p className="mt-0.5 text-xs text-slate-300">{debugHints.symptom}</p>
          </div>

          <div className="space-y-2">
            {(debugHints.commands || []).map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <code className="block break-all font-mono text-xs text-emerald-300">
                    $ {item.cmd}
                  </code>
                  <span className="text-[11px] text-slate-400">{item.description}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(item.cmd, idx)}
                  className="inline-flex shrink-0 items-center gap-1 self-start rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-300 hover:border-cyan-500/60 hover:text-cyan-300 sm:self-center"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}