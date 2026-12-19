import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone

import pymysql
import redis
from flask import Flask, g, has_request_context, jsonify, make_response, request
from prometheus_flask_exporter import PrometheusMetrics


class JsonLogFormatter(logging.Formatter):
    def format(self, record):
        trace_id = "none"
        if has_request_context() and hasattr(g, "trace_id"):
            trace_id = g.trace_id

        log_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "trace_id": trace_id,
            "message": record.getMessage(),
        }

        for field in ("method", "path", "status_code", "duration_ms", "mode", "cache_status"):
            if hasattr(record, field):
                log_entry[field] = getattr(record, field)

        return json.dumps(log_entry)


handler = logging.StreamHandler()
handler.setFormatter(JsonLogFormatter())

root_logger = logging.getLogger()
root_logger.handlers = [handler]
root_logger.setLevel(logging.INFO)

logger = logging.getLogger("sandbox-api")

app = Flask(__name__)
metrics = PrometheusMetrics(app, group_by="endpoint")

DB_HOST = os.getenv("DB_HOST", "mariadb")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_NAME = os.getenv("MYSQL_DATABASE", "sandbox_db")
DB_USER = os.getenv("MYSQL_USER", "app_user")
DB_PASSWORD = os.getenv("MYSQL_PASSWORD", "ChangeMeApp123!")

REDIS_HOST = os.getenv("REDIS_HOST", "redis")
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))
CACHE_TTL = int(os.getenv("CACHE_TTL_SECONDS", "60"))
CACHE_KEY = "items:all"

TRACE_CACHE_KEY = "trace:probe"
TRACE_CACHE_TTL = int(os.getenv("TRACE_CACHE_TTL_SECONDS", "15"))
TRACE_SLOW_DELAY = float(os.getenv("TRACE_SLOW_DELAY_SECONDS", "6.5"))

redis_client = redis.Redis(
    host=REDIS_HOST,
    port=REDIS_PORT,
    decode_responses=True,
    socket_connect_timeout=2,
    socket_timeout=2,
)


@app.before_request
def attach_trace_context():
    incoming_trace_id = (request.headers.get("X-Trace-ID") or "").strip()
    g.trace_id = incoming_trace_id or f"flk-{uuid.uuid4().hex[:8]}"
    g.request_start = time.perf_counter()


@app.after_request
def log_request_completion(response):
    trace_id = getattr(g, "trace_id", "none")
    response.headers["X-Trace-ID"] = trace_id
    duration_ms = round((time.perf_counter() - getattr(g, "request_start", time.perf_counter())) * 1000, 2)
    if request.path != "/metrics":
        logger.info(
            "Request completed",
            extra={
                "method": request.method,
                "path": request.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
    return response


def get_db_connection():
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=3,
        autocommit=True,
    )


def init_db():
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS items (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    title VARCHAR(255) NOT NULL,
                    url VARCHAR(512) DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
                """
            )
    finally:
        conn.close()


def serialize_items(rows):
    result = []
    for row in rows:
        item = dict(row)
        if isinstance(item.get("created_at"), datetime):
            item["created_at"] = item["created_at"].isoformat()
        result.append(item)
    return result


def invalidate_cache():
    try:
        redis_client.delete(CACHE_KEY)
    except redis.RedisError as exc:
        logger.warning("Redis cache invalidation failed: %s", exc)


def query_trace_db():
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS item_count, NOW() AS db_time FROM items")
            row = cursor.fetchone() or {}
    finally:
        conn.close()

    db_time = row.get("db_time")
    if isinstance(db_time, datetime):
        db_time = db_time.isoformat()

    return {
        "item_count": int(row.get("item_count", 0)),
        "db_time": str(db_time) if db_time is not None else None,
    }


@app.route("/", methods=["GET"])
def index():
    return jsonify(
        {
            "service": "unified-prod-sandbox",
            "status": "running",
            "endpoints": ["/health", "/api/items", "/api/trace"],
        }
    )


@app.route("/health", methods=["GET"])
def health():
    checks = {"database": "ok", "cache": "ok"}
    healthy = True

    try:
        conn = get_db_connection()
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1")
        conn.close()
    except Exception as exc:
        logger.error("Healthcheck DB error: %s", exc)
        checks["database"] = "error"
        healthy = False

    try:
        redis_client.ping()
    except Exception as exc:
        logger.error("Healthcheck Redis error: %s", exc)
        checks["cache"] = "error"
        healthy = False

    status_code = 200 if healthy else 503
    return jsonify({"status": "healthy" if healthy else "unhealthy", "checks": checks}), status_code


@app.route("/api/trace", methods=["GET"])
def trace_request():
    flask_start = time.perf_counter()
    trace_id = g.trace_id
    mode = (request.args.get("mode") or "normal").strip().lower()

    if mode not in ("normal", "force_db", "slow"):
        return jsonify(
            {
                "trace_id": trace_id,
                "mode": mode,
                "status": "error",
                "error": "invalid mode; expected one of: normal, force_db, slow",
            }
        ), 400

    layers = {
        "flask": {"status": "ok", "latency_ms": 0.0},
        "redis": {"status": "skipped", "action": "bypassed", "latency_ms": 0.0, "error": None},
        "mariadb": {"status": "skipped", "action": "bypassed", "latency_ms": 0.0, "error": None},
    }

    if mode == "slow":
        logger.warning(
            "Simulating slow backend response (%.2fs) to trigger upstream timeout",
            TRACE_SLOW_DELAY,
            extra={"mode": mode},
        )
        time.sleep(TRACE_SLOW_DELAY)
        layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
        return jsonify(
            {
                "trace_id": trace_id,
                "mode": mode,
                "status": "ok",
                "cache_status": "BYPASS",
                "failed_layer": None,
                "error": None,
                "data": {"delayed_seconds": TRACE_SLOW_DELAY},
                "layers": layers,
            }
        ), 200

    if mode == "normal":
        redis_start = time.perf_counter()
        try:
            cached = redis_client.get(TRACE_CACHE_KEY)
            redis_ms = round((time.perf_counter() - redis_start) * 1000, 2)
        except Exception as exc:
            redis_ms = round((time.perf_counter() - redis_start) * 1000, 2)
            logger.error("Trace Redis read failed: %s", exc, extra={"mode": mode})
            layers["redis"] = {
                "status": "error",
                "action": "read",
                "latency_ms": redis_ms,
                "error": str(exc),
            }
            layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
            return jsonify(
                {
                    "trace_id": trace_id,
                    "mode": mode,
                    "status": "error",
                    "cache_status": "ERROR",
                    "failed_layer": "redis",
                    "error": f"Redis unavailable: {exc}",
                    "data": None,
                    "layers": layers,
                }
            ), 503

        if cached is not None:
            layers["redis"] = {
                "status": "ok",
                "action": "hit",
                "latency_ms": redis_ms,
                "ttl_seconds": TRACE_CACHE_TTL,
                "error": None,
            }
            layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
            logger.info("Trace cache HIT", extra={"mode": mode, "cache_status": "HIT"})
            resp = make_response(
                jsonify(
                    {
                        "trace_id": trace_id,
                        "mode": mode,
                        "status": "ok",
                        "cache_status": "HIT",
                        "failed_layer": None,
                        "error": None,
                        "data": json.loads(cached),
                        "layers": layers,
                    }
                ),
                200,
            )
            resp.headers["X-Cache"] = "HIT"
            return resp

        # Cache MISS -> query MariaDB and populate Redis
        db_start = time.perf_counter()
        try:
            db_data = query_trace_db()
            db_ms = round((time.perf_counter() - db_start) * 1000, 2)
            layers["mariadb"] = {
                "status": "ok",
                "action": "query",
                "latency_ms": db_ms,
                "error": None,
            }
        except Exception as exc:
            db_ms = round((time.perf_counter() - db_start) * 1000, 2)
            logger.error("Trace MariaDB query failed: %s", exc, extra={"mode": mode})
            layers["redis"] = {
                "status": "ok",
                "action": "miss",
                "latency_ms": redis_ms,
                "error": None,
            }
            layers["mariadb"] = {
                "status": "error",
                "action": "query",
                "latency_ms": db_ms,
                "error": str(exc),
            }
            layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
            return jsonify(
                {
                    "trace_id": trace_id,
                    "mode": mode,
                    "status": "error",
                    "cache_status": "MISS",
                    "failed_layer": "mariadb",
                    "error": f"MariaDB unavailable: {exc}",
                    "data": None,
                    "layers": layers,
                }
            ), 503

        redis_write_start = time.perf_counter()
        try:
            redis_client.setex(TRACE_CACHE_KEY, TRACE_CACHE_TTL, json.dumps(db_data))
            redis_total_ms = round(
                redis_ms + ((time.perf_counter() - redis_write_start) * 1000), 2
            )
            layers["redis"] = {
                "status": "ok",
                "action": "miss_then_set",
                "latency_ms": redis_total_ms,
                "ttl_seconds": TRACE_CACHE_TTL,
                "error": None,
            }
        except Exception as exc:
            redis_total_ms = round(
                redis_ms + ((time.perf_counter() - redis_write_start) * 1000), 2
            )
            logger.error("Trace Redis write failed: %s", exc, extra={"mode": mode})
            layers["redis"] = {
                "status": "error",
                "action": "write",
                "latency_ms": redis_total_ms,
                "error": str(exc),
            }
            layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
            return jsonify(
                {
                    "trace_id": trace_id,
                    "mode": mode,
                    "status": "error",
                    "cache_status": "ERROR",
                    "failed_layer": "redis",
                    "error": f"Redis write failed: {exc}",
                    "data": db_data,
                    "layers": layers,
                }
            ), 503

        layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
        logger.info("Trace cache MISS populated", extra={"mode": mode, "cache_status": "MISS"})
        resp = make_response(
            jsonify(
                {
                    "trace_id": trace_id,
                    "mode": mode,
                    "status": "ok",
                    "cache_status": "MISS",
                    "failed_layer": None,
                    "error": None,
                    "data": db_data,
                    "layers": layers,
                }
            ),
            200,
        )
        resp.headers["X-Cache"] = "MISS"
        return resp

    # mode == "force_db"
    db_start = time.perf_counter()
    try:
        db_data = query_trace_db()
        db_ms = round((time.perf_counter() - db_start) * 1000, 2)
        layers["mariadb"] = {
            "status": "ok",
            "action": "query",
            "latency_ms": db_ms,
            "error": None,
        }
    except Exception as exc:
        db_ms = round((time.perf_counter() - db_start) * 1000, 2)
        logger.error("Trace force_db MariaDB query failed: %s", exc, extra={"mode": mode})
        layers["mariadb"] = {
            "status": "error",
            "action": "query",
            "latency_ms": db_ms,
            "error": str(exc),
        }
        layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
        return jsonify(
            {
                "trace_id": trace_id,
                "mode": mode,
                "status": "error",
                "cache_status": "BYPASS",
                "failed_layer": "mariadb",
                "error": f"MariaDB unavailable: {exc}",
                "data": None,
                "layers": layers,
            }
        ), 503

    layers["flask"]["latency_ms"] = round((time.perf_counter() - flask_start) * 1000, 2)
    logger.info("Trace force_db succeeded", extra={"mode": mode, "cache_status": "BYPASS"})
    resp = make_response(
        jsonify(
            {
                "trace_id": trace_id,
                "mode": mode,
                "status": "ok",
                "cache_status": "BYPASS",
                "failed_layer": None,
                "error": None,
                "data": db_data,
                "layers": layers,
            }
        ),
        200,
    )
    resp.headers["X-Cache"] = "BYPASS"
    return resp


@app.route("/api/items", methods=["GET"])
def list_items():
    try:
        cached = redis_client.get(CACHE_KEY)
        if cached is not None:
            resp = make_response(jsonify({"source": "cache", "items": json.loads(cached)}), 200)
            resp.headers["X-Cache"] = "HIT"
            return resp
    except redis.RedisError as exc:
        logger.warning("Redis read failed, falling back to MariaDB: %s", exc)

    try:
        conn = get_db_connection()
        try:
            with conn.cursor() as cursor:
                cursor.execute("SELECT id, title, url, created_at FROM items ORDER BY id DESC")
                items = serialize_items(cursor.fetchall())
        finally:
            conn.close()
    except Exception as exc:
        logger.error("Database read failed: %s", exc)
        return jsonify({"error": "database unavailable"}), 503

    try:
        redis_client.setex(CACHE_KEY, CACHE_TTL, json.dumps(items))
    except redis.RedisError as exc:
        logger.warning("Redis write failed: %s", exc)

    resp = make_response(jsonify({"source": "database", "items": items}), 200)
    resp.headers["X-Cache"] = "MISS"
    return resp


@app.route("/api/items", methods=["POST"])
def create_item():
    payload = request.get_json(silent=True) or {}
    title = (payload.get("title") or "").strip()
    url = (payload.get("url") or "").strip()

    if not title:
        return jsonify({"error": "field 'title' is required"}), 400

    try:
        conn = get_db_connection()
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO items (title, url) VALUES (%s, %s)",
                    (title, url),
                )
                item_id = cursor.lastrowid
        finally:
            conn.close()
    except Exception as exc:
        logger.error("Database insert failed: %s", exc)
        return jsonify({"error": "database unavailable"}), 503

    invalidate_cache()
    return jsonify({"id": item_id, "title": title, "url": url}), 201


@app.route("/api/items/<int:item_id>", methods=["DELETE"])
def delete_item(item_id):
    try:
        conn = get_db_connection()
        try:
            with conn.cursor() as cursor:
                affected = cursor.execute("DELETE FROM items WHERE id = %s", (item_id,))
        finally:
            conn.close()
    except Exception as exc:
        logger.error("Database delete failed: %s", exc)
        return jsonify({"error": "database unavailable"}), 503

    if affected == 0:
        return jsonify({"error": "item not found"}), 404

    invalidate_cache()
    return jsonify({"deleted": item_id}), 200


try:
    init_db()
except Exception as startup_err:
    logger.warning("Initial DB table check deferred: %s", startup_err)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
