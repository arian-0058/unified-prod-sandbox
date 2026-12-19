import asyncio
import os
import time
import uuid
from typing import Any, Dict, Optional, Tuple

import httpx

TARGET_NGINX_URL = os.getenv("TARGET_NGINX_URL", "http://nginx").rstrip("/")
PROBE_TIMEOUT_SECONDS = float(os.getenv("PROBE_TIMEOUT_SECONDS", "10.0"))
BURST_REQUEST_COUNT = 15

EDUCATIONAL_GUIDES: Dict[str, Dict[str, str]] = {
    "client": {
        "role": "Probe / API Client initiating the HTTP request with a unique X-Trace-ID header.",
        "healthy_behavior": "Establishes TCP connection to Nginx on port 80 and receives HTTP 200.",
        "failure_signals": (
            "ConnectError or ConnectTimeout indicates Nginx is down, port 80 is closed, "
            "or frontend-net routing is broken."
        ),
    },
    "nginx": {
        "role": "Reverse Proxy & Edge Gatekeeper on frontend-net (:80) handling rate limits and upstream routing.",
        "healthy_behavior": "Forwards X-Trace-ID to flask-app:5000 and returns X-Handled-By: nginx.",
        "failure_signals": (
            "429 means rate limit triggered at Nginx. 502 means upstream Flask refused/dropped connection. "
            "504 means Flask exceeded proxy_read_timeout (5s)."
        ),
    },
    "flask": {
        "role": "Application Backend (:5000) bridging frontend-net and isolated backend-net.",
        "healthy_behavior": "Implements Cache-Aside logic (Redis first, MariaDB fallback) and logs JSON with trace_id.",
        "failure_signals": (
            "500 indicates an unhandled Python exception. 503 with failed_layer indicates "
            "Redis or MariaDB is unreachable in backend-net."
        ),
    },
    "redis": {
        "role": "In-Memory Cache (:6379) inside internal backend-net with 15s TTL for /api/trace.",
        "healthy_behavior": "Returns cached payload in <2ms (HIT) without touching MariaDB.",
        "failure_signals": (
            "Connection refused or timeout returns 503 with failed_layer='redis'. "
            "Check sandbox-redis container status and maxmemory policy."
        ),
    },
    "mariadb": {
        "role": "Relational Database (:3306) inside internal backend-net storing persistent item records.",
        "healthy_behavior": "Queried only on Cache MISS or force_db mode; results are cached back into Redis.",
        "failure_signals": (
            "Connection error or timeout returns 503 with failed_layer='mariadb'. "
            "Check sandbox-mariadb health, credentials, and max_connections."
        ),
    },
}


def generate_trace_id() -> str:
    return f"trc-{uuid.uuid4().hex[:8]}"


def _base_nodes() -> Dict[str, Dict[str, Any]]:
    return {
        "client": {
            "id": "client",
            "label": "Client (Probe)",
            "network": "frontend-net",
            "container": "trace-visualizer",
            "status": "ok",
            "latency_ms": 0.0,
            "metadata": {},
            "educational_guide": EDUCATIONAL_GUIDES["client"],
        },
        "nginx": {
            "id": "nginx",
            "label": "Nginx (:80)",
            "network": "frontend-net",
            "container": "sandbox-nginx",
            "status": "idle",
            "latency_ms": None,
            "metadata": {},
            "educational_guide": EDUCATIONAL_GUIDES["nginx"],
        },
        "flask": {
            "id": "flask",
            "label": "Flask (:5000)",
            "network": "frontend-net / backend-net",
            "container": "sandbox-flask",
            "status": "idle",
            "latency_ms": None,
            "metadata": {},
            "educational_guide": EDUCATIONAL_GUIDES["flask"],
        },
        "redis": {
            "id": "redis",
            "label": "Redis (:6379)",
            "network": "backend-net",
            "container": "sandbox-redis",
            "status": "idle",
            "latency_ms": None,
            "metadata": {},
            "educational_guide": EDUCATIONAL_GUIDES["redis"],
        },
        "mariadb": {
            "id": "mariadb",
            "label": "MariaDB (:3306)",
            "network": "backend-net",
            "container": "sandbox-mariadb",
            "status": "idle",
            "latency_ms": None,
            "metadata": {},
            "educational_guide": EDUCATIONAL_GUIDES["mariadb"],
        },
    }


def _base_edges() -> Dict[str, Dict[str, Any]]:
    return {
        "client-nginx": {
            "id": "client-nginx",
            "source": "client",
            "target": "nginx",
            "status": "idle",
            "label": "HTTP :80",
        },
        "nginx-flask": {
            "id": "nginx-flask",
            "source": "nginx",
            "target": "flask",
            "status": "idle",
            "label": "Proxy :5000",
        },
        "flask-redis": {
            "id": "flask-redis",
            "source": "flask",
            "target": "redis",
            "status": "idle",
            "label": "Cache :6379",
        },
        "flask-mariadb": {
            "id": "flask-mariadb",
            "source": "flask",
            "target": "mariadb",
            "status": "idle",
            "label": "SQL :3306",
        },
    }


def _build_debug_hints(fault_type: Optional[str], trace_id: str) -> Dict[str, Any]:
    if not fault_type:
        return {
            "available": False,
            "title": "System Healthy",
            "symptom": "No fault detected on the request path.",
            "commands": [],
        }

    hints_map: Dict[str, Dict[str, Any]] = {
        "nginx_unreachable": {
            "title": "Edge Unreachable (Client -> Nginx)",
            "symptom": "TCP connection to Nginx (:80) was refused or timed out.",
            "commands": [
                {"cmd": "docker ps -a --filter name=sandbox-nginx", "description": "Check if Nginx container is up"},
                {"cmd": "docker logs --tail 30 sandbox-nginx", "description": "Inspect Nginx startup/runtime errors"},
                {"cmd": "ss -tulpn | grep :80", "description": "Verify port 80 listener on host"},
                {
                    "cmd": "docker network inspect unified-prod-sandbox_frontend-net",
                    "description": "Verify frontend-net container attachments",
                },
            ],
        },
        "rate_limited_429": {
            "title": "Rate Limit Triggered at Nginx (429)",
            "symptom": "Nginx rejected excess burst traffic before forwarding to Flask.",
            "commands": [
                {
                    "cmd": f"docker logs sandbox-nginx | grep {trace_id}",
                    "description": "Check 429 entries for this trace ID in Nginx access logs",
                },
                {
                    "cmd": "docker exec sandbox-nginx grep -n limit_req /etc/nginx/nginx.conf",
                    "description": "Inspect rate limit zone and burst configuration",
                },
            ],
        },
        "bad_gateway_502": {
            "title": "Upstream Unreachable (502 Bad Gateway)",
            "symptom": "Nginx is healthy, but upstream flask-app:5000 refused or closed the connection.",
            "commands": [
                {"cmd": "docker ps -a --filter name=sandbox-flask", "description": "Check Flask container state"},
                {"cmd": "docker logs --tail 40 sandbox-flask", "description": "Check Gunicorn/Flask crash logs"},
                {
                    "cmd": f"docker logs sandbox-nginx | grep {trace_id}",
                    "description": "Verify upstream_status=502 in Nginx logs",
                },
                {
                    "cmd": "docker network inspect unified-prod-sandbox_frontend-net",
                    "description": "Verify both Nginx and Flask share frontend-net",
                },
            ],
        },
        "gateway_timeout_504": {
            "title": "Upstream Timeout (504 Gateway Timeout)",
            "symptom": "Flask accepted the request but exceeded Nginx proxy_read_timeout (5s).",
            "commands": [
                {
                    "cmd": f"docker logs sandbox-nginx | grep {trace_id}",
                    "description": "Check upstream_response_time in Nginx logs",
                },
                {
                    "cmd": f"docker logs sandbox-flask | grep {trace_id}",
                    "description": "Trace slow execution inside Flask logs",
                },
                {
                    "cmd": "docker stats --no-stream sandbox-flask",
                    "description": "Check if Flask workers are CPU-throttled or stalled",
                },
            ],
        },
        "flask_internal_500": {
            "title": "Application Internal Error (500)",
            "symptom": "Flask raised an unhandled exception while processing the request.",
            "commands": [
                {
                    "cmd": f"docker logs sandbox-flask | grep {trace_id}",
                    "description": "Inspect Flask traceback for this trace ID",
                },
                {"cmd": "docker logs --tail 50 sandbox-flask", "description": "Review recent application errors"},
            ],
        },
        "redis_down_503": {
            "title": "Cache Layer Unavailable (503 -> Redis)",
            "symptom": "Flask reached backend-net but failed to communicate with Redis (:6379).",
            "commands": [
                {"cmd": "docker ps -a --filter name=sandbox-redis", "description": "Check Redis container state"},
                {"cmd": "docker exec sandbox-redis redis-cli ping", "description": "Test Redis responsiveness"},
                {"cmd": "docker logs --tail 30 sandbox-redis", "description": "Inspect Redis server logs"},
                {
                    "cmd": "docker network inspect unified-prod-sandbox_backend-net",
                    "description": "Verify backend-net attachment",
                },
            ],
        },
        "mariadb_down_503": {
            "title": "Database Layer Unavailable (503 -> MariaDB)",
            "symptom": "Flask reached backend-net but failed to query MariaDB (:3306).",
            "commands": [
                {"cmd": "docker ps -a --filter name=sandbox-mariadb", "description": "Check MariaDB container state"},
                {"cmd": "docker logs --tail 40 sandbox-mariadb", "description": "Inspect MariaDB error logs"},
                {
                    "cmd": "docker network inspect unified-prod-sandbox_backend-net",
                    "description": "Verify backend-net attachment",
                },
            ],
        },
    }

    selected = hints_map.get(
        fault_type,
        {
            "title": "Unexpected Fault",
            "symptom": "An unexpected error occurred along the request path.",
            "commands": [
                {"cmd": "docker compose ps", "description": "Check health of all stack containers"},
                {"cmd": f"docker compose logs | grep {trace_id}", "description": "Search trace ID across logs"},
            ],
        },
    )
    return {"available": True, **selected}


def _extract_json(response: httpx.Response) -> Optional[Dict[str, Any]]:
    try:
        data = response.json()
        return data if isinstance(data, dict) else None
    except ValueError:
        return None


def _classify_response(
    trace_id: str,
    scenario: str,
    response: httpx.Response,
    total_ms: float,
    burst_stats: Optional[Dict[str, int]] = None,
) -> Dict[str, Any]:
    nodes = _base_nodes()
    edges = _base_edges()
    headers = {k: v for k, v in response.headers.items()}
    status_code = response.status_code
    payload = _extract_json(response)

    nodes["client"]["latency_ms"] = total_ms
    nodes["client"]["metadata"] = {
        "target_url": str(response.url),
        "scenario": scenario,
        "http_status": status_code,
    }
    edges["client-nginx"]["status"] = "ok"
    edges["client-nginx"]["label"] = f"HTTP {status_code}"

    nginx_meta = {
        "handled_by": headers.get("x-handled-by", "nginx"),
        "upstream_status": headers.get("x-upstream-status", ""),
        "trace_id": headers.get("x-trace-id", trace_id),
        "http_status": status_code,
    }

    # 429 Too Many Requests -> stopped at Nginx
    if status_code == 429:
        nodes["nginx"]["status"] = "error"
        nodes["nginx"]["latency_ms"] = total_ms
        nodes["nginx"]["metadata"] = {**nginx_meta, "error": "Rate limit exceeded (limit_req)"}
        nodes["flask"]["status"] = "skipped"
        nodes["redis"]["status"] = "skipped"
        nodes["mariadb"]["status"] = "skipped"
        edges["nginx-flask"]["status"] = "skipped"
        edges["nginx-flask"]["label"] = "Blocked (429)"
        edges["flask-redis"]["status"] = "skipped"
        edges["flask-mariadb"]["status"] = "skipped"
        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "error",
            "http_status": 429,
            "cache_status": "NONE",
            "total_latency_ms": total_ms,
            "summary": "HTTP 429 Too Many Requests — Nginx rate limiter blocked the request before Flask.",
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": headers,
            "burst_stats": burst_stats,
            "debug_hints": _build_debug_hints("rate_limited_429", trace_id),
        }

    # 502 Bad Gateway -> Nginx healthy, Nginx -> Flask broken
    if status_code == 502:
        nodes["nginx"]["status"] = "ok"
        nodes["nginx"]["latency_ms"] = total_ms
        nodes["nginx"]["metadata"] = {**nginx_meta, "note": "Nginx healthy; upstream connection failed"}
        nodes["flask"]["status"] = "error"
        nodes["flask"]["metadata"] = {"error": "502 Bad Gateway — upstream flask-app:5000 unreachable"}
        nodes["redis"]["status"] = "skipped"
        nodes["mariadb"]["status"] = "skipped"
        edges["nginx-flask"]["status"] = "error"
        edges["nginx-flask"]["label"] = "502 Bad Gateway"
        edges["flask-redis"]["status"] = "skipped"
        edges["flask-mariadb"]["status"] = "skipped"
        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "error",
            "http_status": 502,
            "cache_status": "NONE",
            "total_latency_ms": total_ms,
            "summary": "HTTP 502 Bad Gateway — Nginx is up, but Flask upstream is unreachable.",
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": headers,
            "burst_stats": burst_stats,
            "debug_hints": _build_debug_hints("bad_gateway_502", trace_id),
        }

    # 504 Gateway Timeout -> Nginx healthy, Flask timed out
    if status_code == 504:
        nodes["nginx"]["status"] = "ok"
        nodes["nginx"]["latency_ms"] = total_ms
        nodes["nginx"]["metadata"] = {**nginx_meta, "note": "proxy_read_timeout exceeded"}
        nodes["flask"]["status"] = "error"
        nodes["flask"]["latency_ms"] = total_ms
        nodes["flask"]["metadata"] = {"error": "504 Gateway Timeout — Flask exceeded 5s upstream timeout"}
        nodes["redis"]["status"] = "skipped"
        nodes["mariadb"]["status"] = "skipped"
        edges["nginx-flask"]["status"] = "error"
        edges["nginx-flask"]["label"] = "504 Timeout"
        edges["flask-redis"]["status"] = "skipped"
        edges["flask-mariadb"]["status"] = "skipped"
        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "error",
            "http_status": 504,
            "cache_status": "NONE",
            "total_latency_ms": total_ms,
            "summary": "HTTP 504 Gateway Timeout — Flask took longer than Nginx proxy_read_timeout.",
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": headers,
            "burst_stats": burst_stats,
            "debug_hints": _build_debug_hints("gateway_timeout_504", trace_id),
        }

    # 500 Internal Server Error -> Flask code error
    if status_code == 500:
        nodes["nginx"]["status"] = "ok"
        nodes["nginx"]["metadata"] = nginx_meta
        nodes["flask"]["status"] = "error"
        nodes["flask"]["latency_ms"] = total_ms
        nodes["flask"]["metadata"] = {"error": "500 Internal Server Error inside Flask"}
        nodes["redis"]["status"] = "skipped"
        nodes["mariadb"]["status"] = "skipped"
        edges["nginx-flask"]["status"] = "ok"
        edges["nginx-flask"]["label"] = "HTTP 500"
        edges["flask-redis"]["status"] = "skipped"
        edges["flask-mariadb"]["status"] = "skipped"
        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "error",
            "http_status": 500,
            "cache_status": "NONE",
            "total_latency_ms": total_ms,
            "summary": "HTTP 500 Internal Server Error — unhandled exception in Flask.",
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": headers,
            "burst_stats": burst_stats,
            "debug_hints": _build_debug_hints("flask_internal_500", trace_id),
        }

    # 503 Service Unavailable -> Inspect Flask JSON to pinpoint Redis or MariaDB
    if status_code == 503 and payload and "layers" in payload:
        layers = payload.get("layers", {})
        failed_layer = payload.get("failed_layer")
        flask_ms = layers.get("flask", {}).get("latency_ms", total_ms)
        nginx_overhead = max(0.0, round(total_ms - float(flask_ms or 0.0), 2))

        nodes["nginx"]["status"] = "ok"
        nodes["nginx"]["latency_ms"] = nginx_overhead
        nodes["nginx"]["metadata"] = nginx_meta

        nodes["flask"]["status"] = "ok"
        nodes["flask"]["latency_ms"] = flask_ms
        nodes["flask"]["metadata"] = {
            "mode": payload.get("mode"),
            "failed_layer": failed_layer,
            "error": payload.get("error"),
        }
        edges["nginx-flask"]["status"] = "ok"
        edges["nginx-flask"]["label"] = "Proxy :5000"

        redis_layer = layers.get("redis", {})
        db_layer = layers.get("mariadb", {})

        nodes["redis"]["status"] = redis_layer.get("status", "skipped")
        nodes["redis"]["latency_ms"] = redis_layer.get("latency_ms")
        nodes["redis"]["metadata"] = redis_layer

        nodes["mariadb"]["status"] = db_layer.get("status", "skipped")
        nodes["mariadb"]["latency_ms"] = db_layer.get("latency_ms")
        nodes["mariadb"]["metadata"] = db_layer

        edges["flask-redis"]["status"] = "error" if failed_layer == "redis" else (
            "miss" if redis_layer.get("action") == "miss" else redis_layer.get("status", "skipped")
        )
        edges["flask-redis"]["label"] = (
            "Redis Error" if failed_layer == "redis" else redis_layer.get("action", "skipped")
        )

        edges["flask-mariadb"]["status"] = "error" if failed_layer == "mariadb" else db_layer.get("status", "skipped")
        edges["flask-mariadb"]["label"] = (
            "MariaDB Error" if failed_layer == "mariadb" else db_layer.get("action", "skipped")
        )

        fault_key = "redis_down_503" if failed_layer == "redis" else "mariadb_down_503"
        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "error",
            "http_status": 503,
            "cache_status": payload.get("cache_status", "ERROR"),
            "total_latency_ms": total_ms,
            "summary": payload.get("error") or f"HTTP 503 — backend dependency '{failed_layer}' failed.",
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": headers,
            "burst_stats": burst_stats,
            "debug_hints": _build_debug_hints(fault_key, trace_id),
        }

    # 200 OK (Healthy: HIT, MISS, or BYPASS)
    if status_code == 200 and payload and "layers" in payload:
        layers = payload.get("layers", {})
        cache_status = payload.get("cache_status", "NONE")
        flask_ms = layers.get("flask", {}).get("latency_ms", 0.0)
        nginx_overhead = max(0.0, round(total_ms - float(flask_ms or 0.0), 2))

        nodes["nginx"]["status"] = "ok"
        nodes["nginx"]["latency_ms"] = nginx_overhead
        nodes["nginx"]["metadata"] = nginx_meta

        nodes["flask"]["status"] = "ok"
        nodes["flask"]["latency_ms"] = flask_ms
        nodes["flask"]["metadata"] = {
            "mode": payload.get("mode"),
            "cache_status": cache_status,
            "data": payload.get("data"),
        }
        edges["nginx-flask"]["status"] = "ok"
        edges["nginx-flask"]["label"] = "Proxy :5000"

        redis_layer = layers.get("redis", {})
        db_layer = layers.get("mariadb", {})

        nodes["redis"]["status"] = redis_layer.get("status", "skipped")
        nodes["redis"]["latency_ms"] = redis_layer.get("latency_ms")
        nodes["redis"]["metadata"] = redis_layer

        nodes["mariadb"]["status"] = db_layer.get("status", "skipped")
        nodes["mariadb"]["latency_ms"] = db_layer.get("latency_ms")
        nodes["mariadb"]["metadata"] = db_layer

        if cache_status == "HIT":
            edges["flask-redis"]["status"] = "ok"
            edges["flask-redis"]["label"] = "Cache HIT"
            edges["flask-mariadb"]["status"] = "skipped"
            edges["flask-mariadb"]["label"] = "Skipped"
            summary = f"HTTP 200 OK — Cache HIT served directly from Redis in {total_ms}ms."
        elif cache_status == "MISS":
            edges["flask-redis"]["status"] = "miss"
            edges["flask-redis"]["label"] = "MISS -> SET"
            edges["flask-mariadb"]["status"] = "miss"
            edges["flask-mariadb"]["label"] = "SQL Query"
            summary = f"HTTP 200 OK — Cache MISS; queried MariaDB and populated Redis in {total_ms}ms."
        else:
            edges["flask-redis"]["status"] = "skipped"
            edges["flask-redis"]["label"] = "Bypassed"
            edges["flask-mariadb"]["status"] = "ok" if db_layer.get("status") == "ok" else "skipped"
            edges["flask-mariadb"]["label"] = "Force DB" if db_layer.get("status") == "ok" else "Bypassed"
            summary = f"HTTP 200 OK — Direct MariaDB query (Redis bypassed) in {total_ms}ms."

        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "ok",
            "http_status": 200,
            "cache_status": cache_status,
            "total_latency_ms": total_ms,
            "summary": summary,
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": headers,
            "burst_stats": burst_stats,
            "debug_hints": _build_debug_hints(None, trace_id),
        }

    # Generic unexpected status fallback
    nodes["nginx"]["status"] = "error"
    nodes["nginx"]["latency_ms"] = total_ms
    nodes["nginx"]["metadata"] = {**nginx_meta, "error": f"Unexpected HTTP {status_code}"}
    return {
        "trace_id": trace_id,
        "scenario": scenario,
        "overall_status": "error",
        "http_status": status_code,
        "cache_status": "NONE",
        "total_latency_ms": total_ms,
        "summary": f"Unexpected HTTP {status_code} received from target stack.",
        "nodes": list(nodes.values()),
        "edges": list(edges.values()),
        "raw_headers": headers,
        "burst_stats": burst_stats,
        "debug_hints": _build_debug_hints("unexpected", trace_id),
    }


def _classify_connection_error(
    trace_id: str,
    scenario: str,
    exc: Exception,
    total_ms: float,
    target_url: str,
) -> Dict[str, Any]:
    nodes = _base_nodes()
    edges = _base_edges()

    nodes["client"]["latency_ms"] = total_ms
    nodes["client"]["metadata"] = {"target_url": target_url, "scenario": scenario, "error": str(exc)}

    if isinstance(exc, httpx.ReadTimeout):
        nodes["nginx"]["status"] = "ok"
        nodes["flask"]["status"] = "error"
        nodes["flask"]["metadata"] = {"error": f"Client read timeout: {exc}"}
        edges["client-nginx"]["status"] = "ok"
        edges["client-nginx"]["label"] = "Connected"
        edges["nginx-flask"]["status"] = "error"
        edges["nginx-flask"]["label"] = "Read Timeout"
        edges["flask-redis"]["status"] = "skipped"
        edges["flask-mariadb"]["status"] = "skipped"
        return {
            "trace_id": trace_id,
            "scenario": scenario,
            "overall_status": "error",
            "http_status": 504,
            "cache_status": "NONE",
            "total_latency_ms": total_ms,
            "summary": "ReadTimeout — Target stack did not respond within probe timeout window.",
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "raw_headers": {},
            "burst_stats": None,
            "debug_hints": _build_debug_hints("gateway_timeout_504", trace_id),
        }

    # ConnectError / ConnectTimeout -> Client -> Nginx broken
    nodes["nginx"]["status"] = "error"
    nodes["nginx"]["metadata"] = {"error": f"Connection failed: {exc}"}
    nodes["flask"]["status"] = "skipped"
    nodes["redis"]["status"] = "skipped"
    nodes["mariadb"]["status"] = "skipped"
    edges["client-nginx"]["status"] = "error"
    edges["client-nginx"]["label"] = "Conn Refused / Timeout"
    edges["nginx-flask"]["status"] = "skipped"
    edges["flask-redis"]["status"] = "skipped"
    edges["flask-mariadb"]["status"] = "skipped"

    return {
        "trace_id": trace_id,
        "scenario": scenario,
        "overall_status": "error",
        "http_status": None,
        "cache_status": "NONE",
        "total_latency_ms": total_ms,
        "summary": "Connection Refused / Timeout — Cannot reach Nginx on frontend-net (:80).",
        "nodes": list(nodes.values()),
        "edges": list(edges.values()),
        "raw_headers": {},
        "burst_stats": None,
        "debug_hints": _build_debug_hints("nginx_unreachable", trace_id),
    }


async def _send_single_request(
    client: httpx.AsyncClient,
    url: str,
    trace_id: str,
) -> Tuple[Optional[httpx.Response], Optional[Exception], float]:
    start = time.perf_counter()
    try:
        resp = await client.get(url, headers={"X-Trace-ID": trace_id})
        elapsed = round((time.perf_counter() - start) * 1000, 2)
        return resp, None, elapsed
    except httpx.HTTPError as exc:
        elapsed = round((time.perf_counter() - start) * 1000, 2)
        return None, exc, elapsed


async def run_trace(scenario: str = "normal", base_url: Optional[str] = None) -> Dict[str, Any]:
    target_base = (base_url or TARGET_NGINX_URL).rstrip("/")
    trace_id = generate_trace_id()

    mode_param = "normal" if scenario in ("normal", "burst") else scenario
    target_url = f"{target_base}/api/trace?mode={mode_param}"

    timeout = httpx.Timeout(PROBE_TIMEOUT_SECONDS, connect=3.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        if scenario == "burst":
            batch_start = time.perf_counter()
            tasks = [
                _send_single_request(client, target_url, trace_id)
                for _ in range(BURST_REQUEST_COUNT)
            ]
            results = await asyncio.gather(*tasks)
            total_ms = round((time.perf_counter() - batch_start) * 1000, 2)

            succeeded = 0
            rate_limited = 0
            other_errors = 0
            representative_resp: Optional[httpx.Response] = None
            first_exc: Optional[Exception] = None

            for resp, exc, _ in results:
                if exc is not None:
                    other_errors += 1
                    if first_exc is None:
                        first_exc = exc
                    continue
                if resp is not None:
                    if resp.status_code == 429:
                        rate_limited += 1
                        if representative_resp is None or representative_resp.status_code != 429:
                            representative_resp = resp
                    elif resp.status_code == 200:
                        succeeded += 1
                        if representative_resp is None:
                            representative_resp = resp
                    else:
                        other_errors += 1
                        if representative_resp is None:
                            representative_resp = resp

            burst_stats = {
                "total": BURST_REQUEST_COUNT,
                "succeeded_200": succeeded,
                "rate_limited_429": rate_limited,
                "other_errors": other_errors,
            }

            if representative_resp is None and first_exc is not None:
                res = _classify_connection_error(trace_id, scenario, first_exc, total_ms, target_url)
                res["burst_stats"] = burst_stats
                return res

            assert representative_resp is not None
            return _classify_response(trace_id, scenario, representative_resp, total_ms, burst_stats)

        resp, exc, elapsed_ms = await _send_single_request(client, target_url, trace_id)
        if exc is not None:
            return _classify_connection_error(trace_id, scenario, exc, elapsed_ms, target_url)
        assert resp is not None
        return _classify_response(trace_id, scenario, resp, elapsed_ms)
