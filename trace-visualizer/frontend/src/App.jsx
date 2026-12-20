import React, { useState } from "react";
import { Radar } from "lucide-react";
import ControlBar from "./components/ControlBar.jsx";
import TopologyMap from "./components/TopologyMap.jsx";
import NodeInspector from "./components/NodeInspector.jsx";
import LogTerminal from "./components/LogTerminal.jsx";
import BlindDebugPanel from "./components/BlindDebugPanel.jsx";

export default function App() {
  const [traceData, setTraceData] = useState(null);
  const [loadingScenario, setLoadingScenario] = useState(null);
  const [runKey, setRunKey] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [apiError, setApiError] = useState(null);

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
        throw new Error(`Probe API returned HTTP ${resp.status}`);
      }
      const data = await resp.json();
      setTraceData(data);
      setRunKey((k) => k + 1);
    } catch (err) {
      setApiError(`Unable to reach Trace Visualizer backend: ${err.message}`);
    } finally {
      setLoadingScenario(null);
    }
  };

  const selectedNode =
    selectedNodeId && traceData?.nodes
      ? traceData.nodes.find((n) => n.id === selectedNodeId) || null
      : null;

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Top Header */}
        <header className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 ring-1 ring-cyan-500/40">
              <Radar className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-100">
                Interactive Request Trace Visualizer
              </h1>
              <p className="font-mono text-xs text-slate-400">
                unified-prod-sandbox · Observer Probe & Loki Correlation
              </p>
            </div>
          </div>

          <div className="font-mono text-xs text-slate-500">
            Nginx :80 → Flask :5000 → Redis :6379 / MariaDB :3306
          </div>
        </header>

        {apiError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
            {apiError}
          </div>
        )}

        <ControlBar
          onRunScenario={handleRunScenario}
          loadingScenario={loadingScenario}
          traceData={traceData}
        />

        <TopologyMap
          traceData={traceData}
          runKey={runKey}
          selectedNodeId={selectedNodeId}
          onSelectNode={(node) => setSelectedNodeId(node.id)}
        />

        <BlindDebugPanel debugHints={traceData?.debug_hints} runKey={runKey} />

        <LogTerminal traceId={traceData?.trace_id} runKey={runKey} />
      </div>

      <NodeInspector
        node={selectedNode}
        traceData={traceData}
        onClose={() => setSelectedNodeId(null)}
      />
    </div>
  );
}