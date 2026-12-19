import json
import os
import sys
from unittest.mock import MagicMock, patch

import pytest
import redis

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "src")))

import app as flask_module  # noqa: E402


@pytest.fixture
def client():
    flask_module.app.config["TESTING"] = True
    with flask_module.app.test_client() as test_client:
        yield test_client


def test_index_returns_service_info(client):
    response = client.get("/")
    assert response.status_code == 200
    data = response.get_json()
    assert data["service"] == "unified-prod-sandbox"
    assert data["status"] == "running"
    assert "/api/trace" in data["endpoints"]


def test_health_ok_when_db_and_redis_up(client):
    mock_conn = MagicMock()
    with patch.object(flask_module, "get_db_connection", return_value=mock_conn), \
         patch.object(flask_module.redis_client, "ping", return_value=True):
        response = client.get("/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "healthy"


def test_health_503_when_redis_down(client):
    mock_conn = MagicMock()
    with patch.object(flask_module, "get_db_connection", return_value=mock_conn), \
         patch.object(flask_module.redis_client, "ping", side_effect=Exception("redis down")):
        response = client.get("/health")
    assert response.status_code == 503
    assert response.get_json()["checks"]["cache"] == "error"


def test_list_items_cache_hit(client):
    cached_payload = json.dumps([{"id": 1, "title": "Prometheus", "url": "https://prometheus.io"}])
    with patch.object(flask_module.redis_client, "get", return_value=cached_payload):
        response = client.get("/api/items")
    assert response.status_code == 200
    assert response.headers.get("X-Cache") == "HIT"
    assert response.get_json()["source"] == "cache"


def test_create_item_requires_title(client):
    response = client.post("/api/items", json={"url": "https://example.com"})
    assert response.status_code == 400
    assert "title" in response.get_json()["error"]


def test_trace_normal_cache_hit(client):
    cached = json.dumps({"item_count": 3, "db_time": "2026-01-01T00:00:00"})
    with patch.object(flask_module.redis_client, "get", return_value=cached), \
         patch.object(flask_module, "query_trace_db") as mock_db:
        response = client.get("/api/trace", headers={"X-Trace-ID": "test-hit-001"})

    assert response.status_code == 200
    assert response.headers.get("X-Trace-ID") == "test-hit-001"
    assert response.headers.get("X-Cache") == "HIT"
    data = response.get_json()
    assert data["trace_id"] == "test-hit-001"
    assert data["cache_status"] == "HIT"
    assert data["layers"]["redis"]["status"] == "ok"
    assert data["layers"]["mariadb"]["status"] == "skipped"
    mock_db.assert_not_called()


def test_trace_normal_cache_miss(client):
    db_payload = {"item_count": 5, "db_time": "2026-01-01T00:00:00"}
    with patch.object(flask_module.redis_client, "get", return_value=None), \
         patch.object(flask_module, "query_trace_db", return_value=db_payload), \
         patch.object(flask_module.redis_client, "setex") as mock_setex:
        response = client.get("/api/trace?mode=normal", headers={"X-Trace-ID": "test-miss-001"})

    assert response.status_code == 200
    assert response.headers.get("X-Cache") == "MISS"
    data = response.get_json()
    assert data["cache_status"] == "MISS"
    assert data["layers"]["redis"]["action"] == "miss_then_set"
    assert data["layers"]["mariadb"]["status"] == "ok"
    assert data["data"]["item_count"] == 5
    mock_setex.assert_called_once()


def test_trace_normal_redis_error_returns_503(client):
    with patch.object(
        flask_module.redis_client,
        "get",
        side_effect=redis.RedisError("connection refused"),
    ):
        response = client.get("/api/trace", headers={"X-Trace-ID": "test-redis-err"})

    assert response.status_code == 503
    data = response.get_json()
    assert data["failed_layer"] == "redis"
    assert data["layers"]["redis"]["status"] == "error"
    assert "connection refused" in data["layers"]["redis"]["error"]


def test_trace_normal_db_error_returns_503(client):
    with patch.object(flask_module.redis_client, "get", return_value=None), \
         patch.object(flask_module, "query_trace_db", side_effect=Exception("mariadb down")):
        response = client.get("/api/trace", headers={"X-Trace-ID": "test-db-err"})

    assert response.status_code == 503
    data = response.get_json()
    assert data["failed_layer"] == "mariadb"
    assert data["layers"]["mariadb"]["status"] == "error"
    assert "mariadb down" in data["layers"]["mariadb"]["error"]


def test_trace_force_db_bypasses_redis(client):
    db_payload = {"item_count": 2, "db_time": "2026-01-01T00:00:00"}
    with patch.object(flask_module.redis_client, "get") as mock_redis_get, \
         patch.object(flask_module, "query_trace_db", return_value=db_payload):
        response = client.get("/api/trace?mode=force_db", headers={"X-Trace-ID": "test-db-001"})

    assert response.status_code == 200
    assert response.headers.get("X-Cache") == "BYPASS"
    data = response.get_json()
    assert data["cache_status"] == "BYPASS"
    assert data["layers"]["redis"]["status"] == "skipped"
    assert data["layers"]["mariadb"]["status"] == "ok"
    mock_redis_get.assert_not_called()


def test_trace_slow_mode(client):
    with patch.object(flask_module.time, "sleep") as mock_sleep:
        response = client.get("/api/trace?mode=slow", headers={"X-Trace-ID": "test-slow-001"})

    assert response.status_code == 200
    assert response.get_json()["mode"] == "slow"
    mock_sleep.assert_called_once_with(flask_module.TRACE_SLOW_DELAY)


def test_trace_invalid_mode_returns_400(client):
    response = client.get("/api/trace?mode=unknown")
    assert response.status_code == 400
    assert response.get_json()["status"] == "error"
