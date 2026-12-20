#  Unified Production Sandbox

> 🌐 **Language:** **English** | [فارسی (Persian)](README.MD)

[![CI/CD Pipeline](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-16%20Containers-2496ED?logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Hardened%20Ubuntu%2022.04-EE0000?logo=ansible&logoColor=white)
![Observability](https://img.shields.io/badge/Observability-Prometheus%20%7C%20Grafana%20%7C%20Loki-E6522C?logo=prometheus&logoColor=white)
![Trace Visualizer](https://img.shields.io/badge/Trace%20Visualizer-React%20%7C%20FastAPI-10B981)
![RAM Footprint](https://img.shields.io/badge/Idle%20RAM-%3C%201%20GB-success)

A unified, lightweight, production-grade sandbox built for hands-on **DevOps, SRE, and Chaos Engineering** labs. It integrates the complete lifecycle of a real-world service in a single, reproducible stack:

* **4-Tier Web Stack** (`Nginx` + `Flask/Gunicorn` + `MariaDB` + `Redis`) with automated **Cron backups**
* **Interactive Request Trace Visualizer** (`trace-visualizer`) built with FastAPI, React, Tailwind, and Framer Motion for live `X-Trace-ID` propagation, animated fault classification, Loki log correlation, and bilingual (EN/FA) UI
* **Hardened Linux Target Node** (`Ubuntu 22.04` + `systemd` + `SSH`) provisioned via **Ansible**
* **Full Observability Stack** powered by **Prometheus, Loki, Promtail, Grafana, and Alertmanager** with live Telegram notifications
* **4-Stage CI/CD Pipeline** on GitHub Actions featuring Flake8, Pytest, Hadolint, **Trivy** vulnerability scanning, image publishing, and live smoke testing

All **16 containers** run with pinned lightweight images, isolated Docker networks, and explicit memory caps (`mem_limit`), enabling the entire stack to run smoothly on an **8 GB RAM** host with an actual idle footprint under **1 GB**.

---

## 🏗️ System Architecture & Network Isolation

Service traffic and access boundaries are segmented across **3 isolated Docker networks**. The data tier (`backend-net`) is configured as `internal: true` to block direct external access, while `trace-visualizer` follows the **Observer Pattern** by attaching only to `frontend-net` and `monitoring-net`:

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

## 📡 Interactive Request Trace Visualizer

Running on port `8080`, `trace-visualizer` acts as an isolated observer probe that sends traced requests through Nginx and correlates real-time container logs from Loki:

* **End-to-End `X-Trace-ID` Correlation:** Injects a unique `trc-<8-hex>` header into every probe, propagates it across Nginx and Flask JSON logs, and automatically queries Loki after 1.5s.
* **Animated Live Topology:** Visualizes packet flow across `frontend-net` and `backend-net` with green paths for Cache HIT, amber for Cache MISS, and pulsing red indicators on the exact failing hop (`Conn Refused`, `429`, `502`, `504`, `503 Redis`, `503 MariaDB`).
* **Node Inspector & Blind Debug Mode:** Click any node to inspect raw HTTP response headers, per-layer latency, and SRE notes. On faults, the Blind Debug panel stays collapsed by default so you can diagnose the issue before revealing terminal commands.
* **Bilingual Interface:** Instant English / Persian (`EN | فارسی`) toggle persisted in `localStorage`.

### 4 Built-in Test Scenarios

| Scenario | Expected Behavior | Learning Objective |
| :--- | :--- | :--- |
| **Normal · Cache-Aside** | First click triggers Cache `MISS` (MariaDB query + Redis `SETEX`); second click within 15s returns Cache `HIT` directly from Redis | Observe Cache-Aside flow and latency reduction |
| **Force DB** | Bypasses Redis and queries MariaDB directly | Compare direct database latency against cached responses |
| **Burst Test · 429** | Fires 15 concurrent requests via `asyncio.gather` to trigger Nginx `limit_req` | Verify edge rate limiting (`429`) before traffic hits Flask |
| **Slow Timeout · 504** | Injects a 6.5s Flask delay exceeding Nginx's 5s `proxy_read_timeout` | Reproduce real `504 Gateway Timeout` and correlate logs in Loki |

### Visualizer Previews

#### English UI — Cache MISS & Live Loki Log Stream
![Trace Visualizer English Cache MISS](docs/screenshots/07-trace-visualizer-en-miss.png)

#### Persian UI — Cache MISS & Live Loki Log Stream
![Trace Visualizer Persian Cache MISS](docs/screenshots/08-trace-visualizer-fa-miss.png)

#### Burst Test (429 Too Many Requests) & Blind Debug Mode
![Trace Visualizer 429 Rate Limit and Blind Debug](docs/screenshots/09-trace-visualizer-fa-429-blind-debug.png)

---

## 🧩 Services, Ports & Memory Budget

| Layer | Service | Pinned Image | Memory Cap (`mem_limit`) | Host Port |
| :--- | :--- | :--- | :--- | :--- |
| **Application** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **Application** | Flask API (Gunicorn) | `python:3.12-slim` (Multi-stage, Non-root) | `128 MB` | Internal (`5000`) |
| **Data** | MariaDB (Tuned) | `mariadb:11.4` | `256 MB` | Internal (`3306`) |
| **Data** | Redis Cache | `redis:7.4-alpine` | `64 MB` | Internal (`6379`) |
| **Data** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | — |
| **Linux / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` (SSH) |
| **Observer / UI** | Trace Visualizer | `node:20-alpine` + `python:3.12-slim` (Non-root) | `128 MB` | `8080` |
| **Observability** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **Observability** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **Observability** | Loki + Promtail | `grafana/loki` & `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **Observability** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **Exporters** | cAdvisor + Nginx + MySQL + Redis Exporters | Official lightweight images | `~224 MB` | Internal / `8081` |

---

## 📁 Repository Structure

```text
unified-prod-sandbox/
├── .github/workflows/ci-cd.yml         # 4-stage pipeline (Lint/Test, Hadolint, Trivy, Push, Smoke)
├── ansible/
│   ├── ansible.cfg                     # Ansible config (Inventory, Roles, SSH Pipelining)
│   ├── site.yml                        # Main playbook for OS hardening & Node Exporter setup
│   ├── inventory/hosts.ini             # Target node inventory definition on port 22022
│   ├── roles/
│   │   ├── base_security/              # Non-root sudo user, SSH hardening, UFW, and Fail2ban
│   │   └── node_monitoring/            # Systemd service provisioning for Node Exporter
│   └── target-node/Dockerfile          # Lightweight Ubuntu 22.04 + systemd + SSH target container
├── app/
│   ├── nginx/nginx.conf                # Reverse proxy, X-Trace-ID, JSON logs, rate limiting & /stub_status
│   ├── mariadb/init-exporter.sql       # Auto-provisioning least-privilege MySQL exporter user
│   ├── flask/                          # Cache-Aside CRUD API + /api/trace + JSON logs + Pytest suite
│   └── backup/                         # Lightweight Cron container for compressed backups (7-day retention)
├── trace-visualizer/
│   ├── Dockerfile                      # Multi-stage non-root build with Python healthcheck
│   ├── backend/                        # FastAPI probe engine, fault classifier, Loki client & Pytest suite
│   └── frontend/                       # Bilingual React + Tailwind + Framer Motion UI
├── monitoring/
│   ├── prometheus/                     # 7 scrape targets & 7 warning/critical alert rules
│   ├── alertmanager/alertmanager.yml   # Alert routing to Telegram Bot (Firing & Resolved)
│   ├── loki/loki-config.yml            # TSDB storage engine (Schema v13) with 48h retention
│   ├── promtail/promtail-config.yml    # Docker service discovery log shipping & Nginx JSON parsing
│   └── grafana/provisioning/           # Auto-provisioned datasources & 3 JSON dashboards
├── scenarios/                          # 12 documented Chaos Engineering & SRE troubleshooting labs
├── docs/screenshots/                   # Evidence screenshots (Visualizer, Grafana, Prometheus, Telegram, CI/CD)
├── docker-compose.yml                  # Full 16-container orchestration with isolated networks & limits
└── .env.example                        # Environment variable template (zero hardcoded secrets)
```

---

## 💻 Quick Start Guide

### 1. Clone the Repository, Configure `.env` & Generate SSH Keys

```bash
git clone https://github.com/arian-0058/unified-prod-sandbox.git
cd unified-prod-sandbox

cp .env.example .env
# (Optional) Add your TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env to enable live Telegram alerts.

ssh-keygen -t ed25519 -f ansible/target-node/id_ed25519 -N "" -C "sandbox-ansible-key"
```

### 2. Spin Up the Entire Stack

```bash
docker compose up -d --build
docker compose ps
```

### 3. Harden the Linux Target Node & Deploy Node Exporter with Ansible

```bash
cd ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

# On WSL/Windows, copy the private key to /tmp to enforce strict 600 permissions:
cp target-node/id_ed25519 /tmp/sandbox_ed25519 && chmod 600 /tmp/sandbox_ed25519

ansible all -m ping --private-key /tmp/sandbox_ed25519
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519

# Second run to verify Idempotence (changed=0, failed=0):
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519
```

### 4. Access Endpoints & Dashboards

| Service | URL | Credentials / Notes |
| :--- | :--- | :--- |
| **Trace Visualizer** | `http://localhost:8080` | Interactive topology, 4 probe scenarios & live Loki logs |
| **Application API** | `http://localhost/health` & `http://localhost/api/trace` | Healthcheck, CRUD & traced probe endpoints |
| **Grafana** | `http://localhost:3000` | `admin` / `admin` → Folder: `Sandbox Observability` |
| **Prometheus** | `http://localhost:9090/targets` & `http://localhost:9090/alerts` | 7 active scrape targets & alert rules |
| **Alertmanager** | `http://localhost:9093` | Active alerts & silences UI |
| **cAdvisor** | `http://localhost:8081` | Real-time container resource metrics |

---

## 📊 Observability, Alerting & CI/CD Previews

### 1. Prometheus Scrape Targets (All 7 Targets `UP`)

![Prometheus Targets](docs/screenshots/04-prometheus-targets.png)

### 2. Auto-Provisioned Grafana Dashboards (Provisioning as Code)

#### Traffic & Application (Golden Signals)

![Grafana Traffic and Golden Signals](docs/screenshots/01-dashboard-traffic-app.png)

#### Databases Health (MariaDB & Redis)

![Grafana Databases Health](docs/screenshots/02-dashboard-databases.png)

#### Infrastructure, Containers & Live Logs

![Grafana Infrastructure and Logs](docs/screenshots/03-dashboard-infra-logs.png)

### 3. Live Telegram Alerting (`Firing` / `Resolved`) & Green CI/CD Pipeline

#### Redis Outage & Recovery Alert on Telegram

![Telegram Alertmanager Notification](docs/screenshots/05-telegram-alerts.png.jpg)

#### 4-Stage GitHub Actions CI/CD Pipeline

![GitHub Actions CI/CD Pipeline](docs/screenshots/06-github-actions-green.png.png)

---

## 🧪 SRE & Chaos Drills (`scenarios/`)

The `scenarios/` directory includes 12 real-world failure injection and root-cause analysis labs built directly on top of this stack, covering Redis OOM eviction, MariaDB connection exhaustion, silent Promtail log ingestion stops, metadata lock timeouts, CFS CPU throttling, and Gunicorn worker starvation.

---

## 🛠️ Engineering Decisions & Troubleshooting (RCA)

* **Running a Real Linux Target on WSL Without Heavy VMs:**
  Instead of 2–4 GB virtual machines, a container based on `geerlingguy/docker-ubuntu2204-ansible` with full `systemd` and SSH on port `22022` keeps RAM usage under 200 MB while avoiding Hyper-V reserved port range conflicts on Windows.
* **Tuning MariaDB for 8 GB RAM Hosts:**
  Configured `--innodb-buffer-pool-size=64M` and `--max-connections=50` so MariaDB operates at ~85 MB RAM, keeping the entire 16-container stack under 1 GB during normal operation.
* **Observer Pattern Isolation for Trace Visualizer:**
  `trace-visualizer` intentionally has no access to `backend-net`, forcing all probes through Nginx and preserving strict network segmentation.
* **Secret-Free Telegram Credential Injection in Alertmanager:**
  A lightweight `sed` entrypoint wrapper injects `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` at container startup, keeping sensitive tokens completely out of Git history.
