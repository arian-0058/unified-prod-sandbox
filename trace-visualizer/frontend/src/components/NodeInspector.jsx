import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Radio, X } from "lucide-react";

export default function NodeInspector({ node, traceData, onClose, lang, t }) {
  const [activeTab, setActiveTab] = useState("telemetry");
  const isRtl = lang === "fa";
  const guide = node ? t.guides[node.id] : null;

  return (
    <AnimatePresence>
      {node && (
        <motion.aside
          initial={{ x: isRtl ? "-100%" : "100%" }}
          animate={{ x: 0 }}
          exit={{ x: isRtl ? "-100%" : "100%" }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className={`fixed inset-y-0 z-40 flex w-full max-w-md flex-col border-zinc-800 bg-[#0d0d10] shadow-2xl ${
            isRtl ? "left-0 border-r" : "right-0 border-l"
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100" dir="ltr">
                {node.label.replace(/[()]/g, "")}
              </h3>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500" dir="ltr">
                {node.container || node.id} · {node.network || "network"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-zinc-800 bg-[#09090b] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("telemetry")}
              className={`flex items-center justify-center gap-2 rounded py-2 text-xs font-medium transition ${
                activeTab === "telemetry"
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {t.inspector.telemetryTab}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("guide")}
              className={`flex items-center justify-center gap-2 rounded py-2 text-xs font-medium transition ${
                activeTab === "guide"
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t.inspector.guideTab}
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-5 text-sm">
            {activeTab === "telemetry" ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-md border border-zinc-800 bg-[#111114] p-3">
                    <div className="text-[11px] text-zinc-500">{t.inspector.nodeStatus}</div>
                    <div
                      className={`mt-1 font-mono text-sm font-semibold uppercase ${
                        node.status === "error"
                          ? "text-rose-400"
                          : node.status === "ok"
                            ? "text-emerald-400"
                            : "text-zinc-300"
                      }`}
                    >
                      {node.status}
                    </div>
                  </div>
                  <div className="rounded-md border border-zinc-800 bg-[#111114] p-3">
                    <div className="text-[11px] text-zinc-500">{t.inspector.layerLatency}</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-100" dir="ltr">
                      {node.latency_ms !== null && node.latency_ms !== undefined
                        ? `${node.latency_ms} ms`
                        : "—"}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-medium text-zinc-400">
                    {t.inspector.metadataTitle}
                  </h4>
                  <pre
                    dir="ltr"
                    className="overflow-x-auto rounded-md border border-zinc-800 bg-[#09090b] p-3 font-mono text-xs text-zinc-300"
                  >
                    {JSON.stringify(node.metadata || {}, null, 2)}
                  </pre>
                </div>

                {traceData?.raw_headers && Object.keys(traceData.raw_headers).length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-medium text-zinc-400">
                      {t.inspector.headersTitle}
                    </h4>
                    <div
                      dir="ltr"
                      className="divide-y divide-zinc-800/80 rounded-md border border-zinc-800 bg-[#09090b] font-mono text-xs"
                    >
                      {Object.entries(traceData.raw_headers).map(([key, val]) => (
                        <div key={key} className="flex justify-between gap-3 px-3 py-2">
                          <span className="shrink-0 text-zinc-400">{key}</span>
                          <span className="truncate text-right text-zinc-200">{val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-md border border-zinc-800 bg-[#111114] p-4">
                  <div className="text-xs font-semibold text-zinc-200">{t.inspector.roleTitle}</div>
                  <p className="mt-1.5 text-xs leading-6 text-zinc-400">
                    {guide?.role || t.inspector.noGuide}
                  </p>
                </div>

                <div className="rounded-md border border-zinc-800 bg-[#111114] p-4">
                  <div className="text-xs font-semibold text-emerald-400">
                    {t.inspector.healthyTitle}
                  </div>
                  <p className="mt-1.5 text-xs leading-6 text-zinc-400">{guide?.healthy || "—"}</p>
                </div>

                <div className="rounded-md border border-zinc-800 bg-[#111114] p-4">
                  <div className="text-xs font-semibold text-rose-400">
                    {t.inspector.failureTitle}
                  </div>
                  <p className="mt-1.5 text-xs leading-6 text-zinc-400">{guide?.failure || "—"}</p>
                </div>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}