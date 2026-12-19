import os
import re
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

LOKI_URL = os.getenv("LOKI_URL", "http://loki:3100").rstrip("/")
LOKI_TIMEOUT_SECONDS = float(os.getenv("LOKI_TIMEOUT_SECONDS", "3.0"))
TRACE_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def _normalize_service_name(container_name: str) -> str:
    lowered = container_name.lower()
    if "nginx" in lowered:
        return "nginx"
    if "flask" in lowered:
        return "flask"
    return container_name or "unknown"


def _ns_to_iso(ts_ns: str) -> str:
    try:
        seconds = int(ts_ns) / 1_000_000_000
        return datetime.fromtimestamp(seconds, tz=timezone.utc).isoformat()
    except (ValueError, OSError):
        return ts_ns


async def fetch_logs_for_trace(
    trace_id: str,
    loki_url: Optional[str] = None,
    lookback_minutes: int = 15,
) -> Dict[str, Any]:
    if not TRACE_ID_PATTERN.match(trace_id):
        return {
            "trace_id": trace_id,
            "loki_available": True,
            "count": 0,
            "logs": [],
            "error": "invalid trace_id format",
        }

    base_url = (loki_url or LOKI_URL).rstrip("/")
    query = f'{{container=~"sandbox-nginx|sandbox-flask"}} |= "{trace_id}"'

    now_ns = time.time_ns()
    start_ns = now_ns - (lookback_minutes * 60 * 1_000_000_000)

    params = {
        "query": query,
        "start": str(start_ns),
        "end": str(now_ns),
        "limit": "100",
        "direction": "forward",
    }

    try:
        async with httpx.AsyncClient(timeout=LOKI_TIMEOUT_SECONDS) as client:
            resp = await client.get(f"{base_url}/loki/api/v1/query_range", params=params)
            if resp.status_code != 200:
                return {
                    "trace_id": trace_id,
                    "loki_available": False,
                    "count": 0,
                    "logs": [],
                    "error": f"Loki returned HTTP {resp.status_code}",
                }
            data = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        return {
            "trace_id": trace_id,
            "loki_available": False,
            "count": 0,
            "logs": [],
            "error": f"Loki unreachable: {exc}",
        }

    entries: List[Dict[str, Any]] = []
    streams = data.get("data", {}).get("result", [])
    for stream_obj in streams:
        labels = stream_obj.get("stream", {})
        container = labels.get("container", "unknown")
        service = _normalize_service_name(container)
        for ts_ns, line in stream_obj.get("values", []):
            entries.append(
                {
                    "timestamp_ns": int(ts_ns),
                    "timestamp": _ns_to_iso(ts_ns),
                    "container": container,
                    "service": service,
                    "line": line,
                }
            )

    entries.sort(key=lambda item: item["timestamp_ns"])

    return {
        "trace_id": trace_id,
        "loki_available": True,
        "count": len(entries),
        "logs": entries,
        "error": None,
    }
