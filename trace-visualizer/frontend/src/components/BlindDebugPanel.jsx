import React, { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronRight, Copy, Eye, EyeOff, Wrench } from "lucide-react";
import { getLocalizedFaultInfo } from "../i18n.js";

export default function BlindDebugPanel({ traceData, runKey, lang, t }) {
  const [expanded, setExpanded] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  useEffect(() => {
    setExpanded(false);
    setCopiedIdx(null);
  }, [runKey]);

  const debugHints = traceData?.debug_hints;
  if (!debugHints?.available) return null;

  const faultInfo = getLocalizedFaultInfo(traceData, lang);

  const handleCopy = async (cmd, idx) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section className="overflow-hidden rounded-lg border border-amber-500/35 bg-[#14120e]">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start transition hover:bg-amber-500/5"
      >
        <div className="flex items-center gap-3">
          <Wrench className="h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <div className="text-xs font-semibold text-amber-200">{t.blindDebug.title}</div>
            <div className="mt-0.5 text-xs text-zinc-400">{t.blindDebug.subtitle}</div>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
          {expanded ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {expanded ? t.blindDebug.hide : t.blindDebug.reveal}
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-amber-500/20 px-4 py-3.5">
          <div>
            <div className="text-xs font-semibold text-rose-300">{faultInfo?.title}</div>
            <p className="mt-1 text-xs text-zinc-300">{faultInfo?.symptom}</p>
          </div>

          <div className="space-y-2">
            {(debugHints.commands || []).map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-2 rounded border border-zinc-800 bg-[#09090b] p-2.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <code dir="ltr" className="block break-all font-mono text-xs text-emerald-300">
                    $ {item.cmd}
                  </code>
                  <span className="mt-0.5 block text-[11px] text-zinc-500">{item.description}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(item.cmd, idx)}
                  className="inline-flex shrink-0 items-center gap-1 self-start rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-600 hover:text-white sm:self-center"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> {t.blindDebug.copied}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> {t.blindDebug.copy}
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}