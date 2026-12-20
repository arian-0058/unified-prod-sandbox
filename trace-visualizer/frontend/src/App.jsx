import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import ControlBar from "./components/ControlBar.jsx";
import TopologyMap from "./components/TopologyMap.jsx";
import NodeInspector from "./components/NodeInspector.jsx";
import LogTerminal from "./components/LogTerminal.jsx";
import BlindDebugPanel from "./components/BlindDebugPanel.jsx";
import { TRANSLATIONS } from "./i18n.js";

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem("tv_lang") || "en");
  const [traceData, setTraceData] = useState(null);
  const [loadingScenario, setLoadingScenario] = useState(null);
  const [runKey, setRunKey] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [apiError, setApiError] = useState(null);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const isRtl = lang === "fa";

  useEffect(() => {
    localStorage.setItem("tv_lang", lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
  }, [lang, isRtl]);

  const handleRunScenario = async (scenario) => {
    setLoadingScenario(scenario);
    setApiError(null);
    try {
      const resp = await fetch("/api/run-trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario })
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = await resp.json();
      setTraceData(data);
      setRunKey((k) => k + 1);
    } catch (err) {
      setApiError(`${t.errors.backendUnreachable} ${err.message}`);
    } finally {
      setLoadingScenario(null);
    }
  };

  const selectedNode =
    selectedNodeId && traceData?.nodes
      ? traceData.nodes.find((n) => n.id === selectedNodeId) || null
      : null;

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className={`min-h-screen bg-[#09090b] text-zinc-100 ${isRtl ? "font-fa" : "font-sans"}`}
    >
      {/* Top utility header */}
      <header className="border-b border-zinc-800/90 bg-[#0d0d10]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950">
              <Activity className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-zinc-100">{t.appTitle}</h1>
              <p className="font-mono text-[11px] text-zinc-500">{t.appSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              dir="ltr"
              className="hidden rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-[11px] text-zinc-400 md:inline-block"
            >
              Nginx :80 → Flask :5000 → Redis :6379 / MariaDB :3306
            </span>

            {/* Language segmented toggle */}
            <div
              dir="ltr"
              className="inline-flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`rounded px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                  lang === "en" ? "bg-zinc-800 text-white" : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang("fa")}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                  lang === "fa" ? "bg-zinc-800 text-white" : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                فارسی
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6">
        {apiError && (
          <div className="rounded-md border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
            {apiError}
          </div>
        )}

        <ControlBar
          onRunScenario={handleRunScenario}
          loadingScenario={loadingScenario}
          traceData={traceData}
          lang={lang}
          t={t}
        />

        <TopologyMap
          traceData={traceData}
          runKey={runKey}
          selectedNodeId={selectedNodeId}
          onSelectNode={(node) => setSelectedNodeId(node.id)}
          t={t}
        />

        <BlindDebugPanel traceData={traceData} runKey={runKey} lang={lang} t={t} />

        <LogTerminal traceId={traceData?.trace_id} runKey={runKey} t={t} />
      </main>

      <NodeInspector
        node={selectedNode}
        traceData={traceData}
        onClose={() => setSelectedNodeId(null)}
        lang={lang}
        t={t}
      />
    </div>
  );
}