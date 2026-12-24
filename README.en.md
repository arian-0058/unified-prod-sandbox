# Unified Production Sandbox

> Language: **English** | [فارسی (Persian)](README.MD)

[![CI/CD Pipeline](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-16%20Containers-2496ED?logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Ubuntu%2022.04-EE0000?logo=ansible&logoColor=white)
![Observability](https://img.shields.io/badge/Observability-Prometheus%20%7C%20Grafana%20%7C%20Loki-E6522C?logo=prometheus&logoColor=white)
![Trace Visualizer](https://img.shields.io/badge/Trace%20Visualizer-React%20%7C%20FastAPI-10B981)
![RAM Footprint](https://img.shields.io/badge/Idle%20RAM-%3C%201%20GB-success)

A local lab for practicing DevOps, SRE, and failure injection without needing a cloud bill or a beefy workstation. Everything runs in 16 pinned containers with strict memory caps (`mem_limit`), keeping idle RAM usage under 1 GB on an 8 GB host.

What is inside:

* **Web stack and backups:** Nginx, Flask on Gunicorn, MariaDB, Redis, and a small Cron container for compressed database dumps.
* **Trace Visualizer (`trace-visualizer`):** A FastAPI and React app that sends traced requests through Nginx, animates where a request succeeds or fails, and pulls matching logs from Loki. Includes English and Persian UI.
* **Hardened Linux node:** An Ubuntu 22.04 container running `systemd` and SSH, configured and hardened with Ansible.
* **Observability and alerting:** Prometheus, Loki, Promtail, Grafana, and Alertmanager wired to a Telegram bot.
* **CI/CD pipeline:** A 4 stage GitHub Actions workflow running Flake8, Pytest, Hadolint, Trivy vulnerability scans, image pushes, and live smoke tests.

---

## Architecture and Network Isolation

Traffic is split across 3 Docker networks. The data layer (`backend-net`) uses `internal: true` so nothing outside can reach MariaDB or Redis directly. The `trace-visualizer` service follows the Observer pattern and only connects to `frontend-net` and `monitoring-net`.

```mermaid
graph LR
    subgraph External["External & CI/CD"]
        USER["Client / Browser"]
        GH["GitHub Actions CI/CD<br/>Lint • Pytest • Trivy • Push • Smoke"]
        ANS["Ansible Control Node<br/>WSL / Linux"]
    end

    subgraph FrontendNet["frontend-net"]
        NGX["Nginx Reverse Proxy :80<br/>X-Trace-ID • JSON Logs • Rate Limit"]
        APP["Flask API + Gunicorn :5000<br/>CRUD • Cache-Aside • /api/trace • /metrics"]
    end

    subgraph BackendNet["backend-net (internal: true)"]
        DB[("MariaDB 11.4 :3306<br/>Tuned 64M Buffer Pool")]
        RD[("Redis 7.4 :6379<br/>LRU Cache")]
        BKP["DB Cron Backup<br/>mysqldump .sql.gz"]
    end

    subgraph MonitoringNet["monitoring-net"]
        VIS["Trace Visualizer :8080<br/>Observer Probe • React UI • EN/FA"]
        LNX["Linux Target Node :22022<br/>Ubuntu 22.04 • systemd • UFW • Fail2ban"]
        EXP["Exporters<br/>cAdvisor • Nginx • MySQL • Redis • Node"]
        PROM["Prometheus :9090<br/>7 Targets • 7 Alert Rules"]
        LOKI["Promtail ➔ Loki :3100<br/>TSDB v13 • JSON Parsing"]
        GRAF["Grafana :3000<br/>3 Auto-Provisioned Dashboards"]
        AM["Alertmanager :9093"]
        TG["Telegram Bot<br/>Firing & Resolved"]
    end

    USER -->|:80| NGX -->|:5000| APP
    USER -->|:8080| VIS
    VIS -->|Probe + X-Trace-ID| NGX
    VIS -.->|LogQL Query| LOKI

    APP --> DB
    APP --> RD
    BKP -.->|Cron Dump| DB

    ANS -->|SSH Key Auth| LNX
    NGX -.-> EXP
    DB -.-> EXP
    RD -.-> EXP
    LNX -.->|:9100| PROM
    APP -.->|/metrics| PROM
    EXP --> PROM
    PROM --> GRAF
    LOKI --> GRAF
    PROM -->|Alert Rules| AM -->|Bot API| TG
    GH -.->|Build & Push| APP
```

---

## Request Trace Visualizer

Available on port `8080`, `trace-visualizer` probes the stack from the outside like a real client and correlates the results with live container logs:

* **`X-Trace-ID` tracking:** Every request gets a unique `trc-<8-hex>` header that flows through Nginx and Flask JSON logs. After 1.5 seconds, the backend queries Loki and highlights the matching lines.
* **Live topology map:** Shows request paths across `frontend-net` and `backend-net` with green for Cache HIT, amber for Cache MISS, and red on the exact failing hop (`Conn Refused`, `429`, `502`, `504`, `503 Redis`, `503 MariaDB`).
* **Node inspector and Blind Debug mode:** Click any node to view raw HTTP headers, latency per layer, and troubleshooting notes. When a fault happens, the Blind Debug panel stays collapsed so you can figure out the root cause before checking the terminal commands.
* **Bilingual UI:** Switch between English and Persian (`EN | فارسی`) from the top bar, saved in `localStorage`.

### Built in Test Scenarios

| Scenario | What happens | What you learn |
| :--- | :--- | :--- |
| **Normal (Cache Aside)** | First click causes a Cache `MISS` (MariaDB query + Redis `SETEX`). Clicking again within 15s returns a Cache `HIT` from Redis. | How Cache Aside works and how much latency Redis shaves off. |
| **Force DB** | Skips Redis and queries MariaDB directly. | Direct comparison between cached and uncached database latency. |
| **Burst Test (429)** | Fires 15 concurrent requests via `asyncio.gather` to trip Nginx `limit_req`. | Verifying edge rate limiting (`429`) before traffic hits Flask. |
| **Slow Timeout (504)** | Adds a 6.5s delay in Flask, crossing Nginx's 5s `proxy_read_timeout`. | Triggering a real `504 Gateway Timeout` and tracing it in Loki. |

### Screenshots

#### English UI: Cache MISS and Live Loki Logs
![Trace Visualizer English Cache MISS](docs/screenshots/07-trace-visualizer-en-miss.png)

#### Persian UI: Cache MISS and Live Loki Logs
![Trace Visualizer Persian Cache MISS](docs/screenshots/08-trace-visualizer-fa-miss.png)

#### Burst Test (429) and Blind Debug Mode
![Trace Visualizer 429 Rate Limit and Blind Debug](docs/screenshots/09-trace-visualizer-fa-429-blind-debug.png)

---

## Services, Ports, and Memory Limits

| Layer | Service | Image | Memory Cap (`mem_limit`) | Host Port |
| :--- | :--- | :--- | :--- | :--- |
| **Application** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **Application** | Flask API (Gunicorn) | `python:3.12-slim` (Multi stage, Non root) | `128 MB` | Internal (`5000`) |
| **Data** | MariaDB | `mariadb:11.4` | `256 MB` | Internal (`3306`) |
| **Data** | Redis Cache | `redis:7.4-alpine` | `64 MB` | Internal (`6379`) |
| **Data** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | None |
| **Linux / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` (SSH) |
| **Observer / UI** | Trace Visualizer | `node:20-alpine` + `python:3.12-slim` (Non root) | `128 MB` | `8080` |
| **Observability** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **Observability** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **Observability** | Loki + Promtail | `grafana/loki` & `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **Observability** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **Exporters** | cAdvisor, Nginx, MySQL, Redis | Official lightweight images | `~224 MB` | Internal / `8081` |

---

## Repository Structure

```text
unified-prod-sandbox/
├── .github/workflows/ci-cd.yml         # 4 stage pipeline (Lint, Test, Hadolint, Trivy, Push, Smoke)
├── ansible/
│   ├── ansible.cfg                     # Inventory, roles path, SSH pipelining
│   ├── site.yml                        # Main playbook for OS hardening and Node Exporter
│   ├── inventory/hosts.ini             # Target node inventory on port 22022
│   ├── roles/
│   │   ├── base_security/              # Non root sudo user, SSH hardening, UFW, Fail2ban
│   │   └── node_monitoring/            # Systemd service for Node Exporter
│   └── target-node/Dockerfile          # Ubuntu 22.04 + systemd + SSH target container
├── app/
│   ├── nginx/nginx.conf                # Reverse proxy, X-Trace-ID, JSON logs, rate limit, /stub_status
│   ├── mariadb/init-exporter.sql       # Least privilege MySQL exporter user
│   ├── flask/                          # Cache Aside CRUD API, /api/trace, JSON logs, Pytest suite
│   └── backup/                         # Cron container for compressed backups (7 day retention)
├── trace-visualizer/
│   ├── Dockerfile                      # Multi stage non root build with Python healthcheck
│   ├── backend/                        # FastAPI probe engine, fault classifier, Loki client, Pytest
│   └── frontend/                       # Bilingual React, Tailwind, and Framer Motion UI
├── monitoring/
│   ├── prometheus/                     # 7 scrape targets and 7 alert rules
│   ├── alertmanager/alertmanager.yml   # Telegram alert routing (Firing and Resolved)
│   ├── loki/loki-config.yml            # TSDB v13 storage with 48h retention
│   ├── promtail/promtail-config.yml    # Docker service discovery and Nginx JSON parsing
│   └── grafana/provisioning/           # Provisioned datasources and 3 JSON dashboards
├── scenarios/                          # 12 documented Chaos Engineering and SRE labs
├── docs/screenshots/                   # Screenshots for Visualizer, Grafana, Prometheus, Telegram, CI/CD
├── docker-compose.yml                  # 16 container orchestration with isolated networks and limits
└── .env.example                        # Environment variable template (no hardcoded secrets)
```

---

## Quick Start

### 1. Clone, configure `.env`, and generate SSH keys

```bash
git clone https://github.com/arian-0058/unified-prod-sandbox.git
cd unified-prod-sandbox

cp .env.example .env
# Optional: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env for live Telegram alerts.

ssh-keygen -t ed25519 -f ansible/target-node/id_ed25519 -N "" -C "sandbox-ansible-key"
```

### 2. Start the stack

```bash
docker compose up -d --build
docker compose ps
```

### 3. Harden the Linux node and install Node Exporter with Ansible

```bash
cd ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

# On WSL/Windows, copy the private key to /tmp to enforce 600 permissions:
cp target-node/id_ed25519 /tmp/sandbox_ed25519 && chmod 600 /tmp/sandbox_ed25519

ansible all -m ping --private-key /tmp/sandbox_ed25519
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519

# Run a second time to verify idempotence (changed=0, failed=0):
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519
```

### 4. Endpoints and Dashboards

| Service | URL | Notes |
| :--- | :--- | :--- |
| **Trace Visualizer** | `http://localhost:8080` | Live topology, 4 probe scenarios, and Loki logs |
| **Application API** | `http://localhost/health` and `http://localhost/api/trace` | Healthcheck, CRUD, and traced probe endpoints |
| **Grafana** | `http://localhost:3000` | Login: `admin` / `admin` (Folder: `Sandbox Observability`) |
| **Prometheus** | `http://localhost:9090/targets` and `http://localhost:9090/alerts` | 7 active targets and alert rules |
| **Alertmanager** | `http://localhost:9093` | Active alerts and silences |
| **cAdvisor** | `http://localhost:8081` | Container resource metrics |

---

## Observability, Alerting, and CI/CD

### Prometheus Scrape Targets (All 7 UP)
![Prometheus Targets](docs/screenshots/04-prometheus-targets.png)

### Provisioned Grafana Dashboards

#### Traffic and Application (Golden Signals)
![Grafana Traffic and Golden Signals](docs/screenshots/01-dashboard-traffic-app.png)

#### Databases Health (MariaDB and Redis)
![Grafana Databases Health](docs/screenshots/02-dashboard-databases.png)

#### Infrastructure, Containers, and Live Logs
![Grafana Infrastructure and Logs](docs/screenshots/03-dashboard-infra-logs.png)

### Live Telegram Alerts and CI/CD Pipeline

#### Redis Outage and Recovery Alert
![Telegram Alertmanager Notification](docs/screenshots/05-telegram-alerts.png.jpg)

#### GitHub Actions Pipeline
![GitHub Actions CI/CD Pipeline](docs/screenshots/06-github-actions-green.png.png)

---

## SRE and Chaos Drills (`scenarios/`)

The `scenarios/` folder contains 12 hands on failure injection and root cause analysis labs built on this stack. They cover Redis OOM eviction, MariaDB connection exhaustion, silent Promtail log drops, metadata lock timeouts, CFS CPU throttling, and Gunicorn worker starvation.

---

## Engineering Notes

* **Linux target on WSL without heavy VMs:** Running `geerlingguy/docker-ubuntu2204-ansible` with full `systemd` and SSH on port `22022` keeps memory under 200 MB instead of burning 2 to 4 GB on a VM, and avoids Windows Hyper V reserved port conflicts.
* **MariaDB tuning for 8 GB hosts:** Setting `--innodb-buffer-pool-size=64M` and `--max-connections=50` holds MariaDB around 85 MB of RAM, keeping the whole 16 container stack under 1 GB at idle.
* **Observer isolation:** `trace-visualizer` has no route to `backend-net`. Every probe has to pass through Nginx, preserving real network boundaries.
* **No secrets in Git for Alertmanager:** A small `sed` entrypoint wrapper injects `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` at startup so credentials never touch the repository.