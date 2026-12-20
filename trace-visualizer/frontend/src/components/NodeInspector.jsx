import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Radio, X } from "lucide-react";

export default function NodeInspector({ node, traceData, onClose }) {
  const [activeTab, setActiveTab] = useState("telemetry");

  return (
    <AnimatePresence>
      {node && (
        <motion.aside
          initial={{ x: "100%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
          className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-800 bg-slate-950/95 shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-100">{node.label}</h3>
              <p className="font-mono text-xs text-slate-400">
                {node.container || node.id} · {node.network || "network"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-900/60 p-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("telemetry")}
              className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition ${
                activeTab === "telemetry"
                  ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Live Telemetry
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("guide")}
              className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition ${
                activeTab === "guide"
                  ? "bg-purple-500/20 text-purple-300 ring-1 ring-purple-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Educational Guide
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 text-sm">
            {activeTab === "telemetry" ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[11px] uppercase text-slate-500">Node Status</div>
                    <div
                      className={`mt-1 font-mono text-sm font-bold uppercase ${
                        node.status === "error"
                          ? "text-rose-400"
                          : node.status === "ok"
                            ? "text-emerald-400"
                            : "text-slate-300"
                      }`}
                    >
                      {node.status}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[11px] uppercase text-slate-500">Layer Latency</div>
                    <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                      {node.latency_ms !== null && node.latency_ms !== undefined
                        ? `${node.latency_ms} ms`
                        : "N/A"}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Layer Metadata & Raw Error
                  </h4>
                  <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-3 font-mono text-xs text-slate-200">
                    {JSON.stringify(node.metadata || {}, null, 2)}
                  </pre>
                </div>

                {traceData?.raw_headers && Object.keys(traceData.raw_headers).length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Captured HTTP Response Headers
                    </h4>
                    <div className="divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-900 font-mono text-xs">
                      {Object.entries(traceData.raw_headers).map(([key, val]) => (
                        <div key={key} className="flex justify-between gap-3 px-3 py-2">
                          <span className="shrink-0 text-cyan-400">{key}</span>
                          <span className="truncate text-right text-slate-300">{val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    Architecture Role
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-300">
                    {node.educational_guide?.role || "No guide available yet. Run a trace first."}
                  </p>
                </div>

                <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Healthy Behavior
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-300">
                    {node.educational_guide?.healthy_behavior || "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-rose-500/20 bg-rose-950/20 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                    Failure Signals & Interview Notes
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-300">
                    {node.educational_guide?.failure_signals || "—"}
                  </p>
                </div>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}