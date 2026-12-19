import asyncio
import os
import sys
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import loki_client  # noqa: E402
import main  # noqa: E402
import tracer  # noqa: E402


def _make_response(status_code: int, json_body=None, headers=None, url="http://nginx/api/trace"):
    default_headers = {
        "X-Handled-By": "nginx",
        "X-Trace-ID": "trc-12345678",
        "X-Upstream-Status": str(status_code),
    }
    if headers:
        default_headers.update(headers)
    if json_body is not None:
        return httpx.Response(status_code, json=json_body, headers=default_headers, request=httpx.Request("GET", url))
    return httpx.Response(status_code, text="error", headers=default_headers, request=httpx.Request("GET", url))


def _patch_httpx_get(side_effect_or_return):
    mock_client = AsyncMock()
    if isinstance(side_effect_or_return, (list, Exception)) or callable(side_effect_or_return):
        mock_client.get.side_effect = side_effect_or_return
    else:
        mock_client.get.return_value = side_effect_or_return
    mock_cm = AsyncMock()
    mock_cm.__aenter__.return_value = mock_client
    mock_cm.__aexit__.return_value = None
    return patch("httpx.AsyncClient", return_value=mock_cm)


def test_run_trace_cache_hit():
    body = {
        "trace_id": "trc-11111111",
        "mode": "normal",
        "status": "ok",
        "cache_status": "HIT",
        "failed_layer": None,
        "error": None,
        "data": {"item_count": 2},
        "layers": {
            "flask": {"status": "ok", "latency_ms": 1.2},
            "redis": {"status": "ok", "action": "hit", "latency_ms": 0.6},
            "mariadb": {"status": "skipped", "action": "bypassed", "latency_ms": 0.0},
        },
    }
    with _patch_httpx_get(_make_response(200, json_body=body)):
        result = asyncio.run(tracer.run_trace("normal", base_url="http://nginx"))

    assert result["overall_status"] == "ok"
    assert result["http_status"] == 200
    assert result["cache_status"] == "HIT"
    nodes = {n["id"]: n for n in result["nodes"]}
    assert nodes["redis"]["status"] == "ok"
    assert nodes["mariadb"]["status"] == "skipped"
    assert result["debug_hints"]["available"] is False


def test_run_trace_cache_miss():
    body = {
        "trace_id": "trc-22222222",
        "mode": "normal",
        "status": "ok",
        "cache_status": "MISS",
        "failed_layer": None,
        "error": None,
        "data": {"item_count": 5},
        "layers": {
            "flask": {"status": "ok", "latency_ms": 12.0},
            "redis": {"status": "ok", "action": "miss_then_set", "latency_ms": 3.1},
            "mariadb": {"status": "ok", "action": "query", "latency_ms": 8.4},
        },
    }
    with _patch_httpx_get(_make_response(200, json_body=body)):
        result = asyncio.run(tracer.run_trace("normal", base_url="http://nginx"))

    assert result["overall_status"] == "ok"
    assert result["cache_status"] == "MISS"
    edges = {e["id"]: e for e in result["edges"]}
    assert edges["flask-redis"]["status"] == "miss"
    assert edges["flask-mariadb"]["status"] == "miss"


def test_run_trace_502_bad_gateway():
    with _patch_httpx_get(_make_response(502)):
        result = asyncio.run(tracer.run_trace("normal", base_url="http://nginx"))

    assert result["overall_status"] == "error"
    assert result["http_status"] == 502
    nodes = {n["id"]: n for n in result["nodes"]}
    edges = {e["id"]: e for e in result["edges"]}
    assert nodes["nginx"]["status"] == "ok"
    assert nodes["flask"]["status"] == "error"
    assert edges["nginx-flask"]["status"] == "error"
    assert result["debug_hints"]["available"] is True


def test_run_trace_504_gateway_timeout():
    with _patch_httpx_get(_make_response(504)):
        result = asyncio.run(tracer.run_trace("slow", base_url="http://nginx"))

    assert result["overall_status"] == "error"
    assert result["http_status"] == 504
    nodes = {n["id"]: n for n in result["nodes"]}
    edges = {e["id"]: e for e in result["edges"]}
    assert nodes["nginx"]["status"] == "ok"
    assert nodes["flask"]["status"] == "error"
    assert edges["nginx-flask"]["label"] == "504 Timeout"


def test_run_trace_429_burst():
    responses = [_make_response(200, json_body={
        "mode": "normal",
        "cache_status": "HIT",
        "layers": {
            "flask": {"status": "ok", "latency_ms": 1.0},
            "redis": {"status": "ok", "action": "hit", "latency_ms": 0.5},
            "mariadb": {"status": "skipped", "action": "bypassed", "latency_ms": 0.0},
        },
    }) for _ in range(5)] + [_make_response(429) for _ in range(10)]

    with _patch_httpx_get(responses):
        result = asyncio.run(tracer.run_trace("burst", base_url="http://nginx"))

    assert result["overall_status"] == "error"
    assert result["http_status"] == 429
    assert result["burst_stats"]["succeeded_200"] == 5
    assert result["burst_stats"]["rate_limited_429"] == 10
    nodes = {n["id"]: n for n in result["nodes"]}
    assert nodes["nginx"]["status"] == "error"
    assert nodes["flask"]["status"] == "skipped"


def test_run_trace_connect_error():
    err = httpx.ConnectError("Connection refused")
    with _patch_httpx_get(err):
        result = asyncio.run(tracer.run_trace("normal", base_url="http://nginx"))

    assert result["overall_status"] == "error"
    assert result["http_status"] is None
    nodes = {n["id"]: n for n in result["nodes"]}
    edges = {e["id"]: e for e in result["edges"]}
    assert nodes["nginx"]["status"] == "error"
    assert edges["client-nginx"]["status"] == "error"
    assert result["debug_hints"]["available"] is True


def test_run_trace_503_mariadb_down():
    body = {
        "trace_id": "trc-33333333",
        "mode": "normal",
        "status": "error",
        "cache_status": "MISS",
        "failed_layer": "mariadb",
        "error": "MariaDB unavailable: connection refused",
        "layers": {
            "flask": {"status": "ok", "latency_ms": 15.0},
            "redis": {"status": "ok", "action": "miss", "latency_ms": 1.1},
            "mariadb": {"status": "error", "action": "query", "latency_ms": 13.5, "error": "connection refused"},
        },
    }
    with _patch_httpx_get(_make_response(503, json_body=body)):
        result = asyncio.run(tracer.run_trace("normal", base_url="http://nginx"))

    assert result["overall_status"] == "error"
    assert result["http_status"] == 503
    nodes = {n["id"]: n for n in result["nodes"]}
    edges = {e["id"]: e for e in result["edges"]}
    assert nodes["flask"]["status"] == "ok"
    assert nodes["mariadb"]["status"] == "error"
    assert edges["flask-mariadb"]["status"] == "error"


def test_loki_client_sorts_and_labels_logs():
    loki_payload = {
        "status": "success",
        "data": {
            "result": [
                {
                    "stream": {"container": "sandbox-flask"},
                    "values": [["1700000002000000000", '{"trace_id":"trc-abc12345","msg":"flask log"}']],
                },
                {
                    "stream": {"container": "sandbox-nginx"},
                    "values": [["1700000001000000000", '{"trace_id":"trc-abc12345","status":200}']],
                },
            ]
        },
    }
    resp = httpx.Response(
        200,
        json=loki_payload,
        request=httpx.Request("GET", "http://loki:3100/loki/api/v1/query_range"),
    )
    with _patch_httpx_get(resp):
        result = asyncio.run(loki_client.fetch_logs_for_trace("trc-abc12345", loki_url="http://loki:3100"))

    assert result["loki_available"] is True
    assert result["count"] == 2
    assert result["logs"][0]["service"] == "nginx"
    assert result["logs"][1]["service"] == "flask"


def test_loki_client_graceful_degradation():
    with _patch_httpx_get(httpx.ConnectError("Loki down")):
        result = asyncio.run(loki_client.fetch_logs_for_trace("trc-abc12345", loki_url="http://loki:3100"))

    assert result["loki_available"] is False
    assert result["logs"] == []
    assert "Loki unreachable" in result["error"]


def test_fastapi_endpoints():
    client = TestClient(main.app)

    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    with patch("main.run_trace", new=AsyncMock(return_value={"trace_id": "trc-deadbeef", "overall_status": "ok"})):
        trace_resp = client.post("/api/run-trace", json={"scenario": "normal"})
    assert trace_resp.status_code == 200
    assert trace_resp.json()["trace_id"] == "trc-deadbeef"

    with patch(
        "main.fetch_logs_for_trace",
        new=AsyncMock(return_value={"trace_id": "trc-deadbeef", "loki_available": True, "count": 0, "logs": []}),
    ):
        logs_resp = client.get("/api/logs/trc-deadbeef")
    assert logs_resp.status_code == 200
    assert logs_resp.json()["loki_available"] is True
