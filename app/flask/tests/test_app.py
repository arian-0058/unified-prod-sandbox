import json
import os
import sys
from unittest.mock import MagicMock, patch

import pytest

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
