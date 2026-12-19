from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from loki_client import fetch_logs_for_trace
from tracer import run_trace

app = FastAPI(
    title="Unified Prod Sandbox — Trace Visualizer API",
    version="1.0.0",
    description="Probe engine and Loki log aggregator for interactive request tracing.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TraceRequest(BaseModel):
    scenario: Literal["normal", "force_db", "slow", "burst"] = "normal"


@app.get("/health")
async def health():
    return {"status": "ok", "service": "trace-visualizer"}


@app.post("/api/run-trace")
async def execute_trace(body: TraceRequest):
    return await run_trace(scenario=body.scenario)


@app.get("/api/logs/{trace_id}")
async def get_trace_logs(trace_id: str):
    return await fetch_logs_for_trace(trace_id=trace_id)


STATIC_DIR = Path(__file__).resolve().parent / "static"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")
