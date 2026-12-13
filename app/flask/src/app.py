import json
import logging
import os
from datetime import datetime

import pymysql
import redis
from flask import Flask, jsonify, make_response, request
from prometheus_flask_exporter import PrometheusMetrics

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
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

redis_client = redis.Redis(
    host=REDIS_HOST,
    port=REDIS_PORT,
    decode_responses=True,
    socket_connect_timeout=2,
    socket_timeout=2,
)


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


@app.route("/", methods=["GET"])
def index():
    return jsonify(
        {
            "service": "unified-prod-sandbox",
            "status": "running",
            "endpoints": ["/health", "/api/items"],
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
