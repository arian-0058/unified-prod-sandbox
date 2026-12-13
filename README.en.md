# 🚀 Unified Production Sandbox

> 🌐 **Language:** **English** | [فارسی (Persian)](README.md)

[![CI/CD Pipeline](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-15%20Containers-2496ED?logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Hardened%20Ubuntu%2022.04-EE0000?logo=ansible&logoColor=white)
![Observability](https://img.shields.io/badge/Observability-Prometheus%20%7C%20Grafana%20%7C%20Loki-E6522C?logo=prometheus&logoColor=white)
![RAM Footprint](https://img.shields.io/badge/Idle%20RAM-%3C%201%20GB-success)

A unified, lightweight, production-grade sandbox built for hands-on **DevOps, SRE, and Chaos Engineering** labs. It integrates the complete lifecycle of a real-world service in a single, reproducible stack:

* **4-Tier Web Stack** (`Nginx` + `Flask/Gunicorn` + `MariaDB` + `Redis`) with automated **Cron backups**
* **Hardened Linux Target Node** (`Ubuntu 22.04` + `systemd` + `SSH`) provisioned via **Ansible**
* **Full Observability Stack** powered by **Prometheus, Loki, Promtail, Grafana, and Alertmanager** with live Telegram notifications
* **4-Stage CI/CD Pipeline** on GitHub Actions featuring Linting, Unit Testing, **Trivy** vulnerability scanning, image publishing, and smoke testing

All **15 containers** run with pinned lightweight images, isolated Docker networks, and explicit memory caps (`mem_limit`), enabling the entire stack to run smoothly on an **8 GB RAM** host with an actual idle footprint under **1 GB**.

---

## 🏗️ System Architecture & Network Isolation

Service traffic and access boundaries are segmented across **3 isolated Docker networks**, with the data tier (`backend-net`) configured as `internal: true` to block direct external access:

```mermaid
graph LR
    subgraph External["External & CI/CD"]
        USER["Client / Load Test"]
        GH["GitHub Actions CI/CD<br/>Lint • Pytest • Trivy • Push • Smoke"]
        ANS["Ansible Control Node<br/>WSL / Linux"]
    end

    subgraph FrontendNet["frontend-net"]
        NGX["Nginx Reverse Proxy :80<br/>JSON Logs • Rate Limit"]
        APP["Flask API + Gunicorn :5000<br/>CRUD • Cache-Aside • /metrics"]
    end

    subgraph BackendNet["backend-net (internal: true)"]
        DB[("MariaDB 11.4 :3306<br/>Tuned 64M Buffer Pool")]
        RD[("Redis 7.4 :6379<br/>LRU Cache")]
        BKP["DB Cron Backup<br/>mysqldump .sql.gz"]
    end

    subgraph MonitoringNet["monitoring-net"]
        LNX["Linux Target Node :22022<br/>Ubuntu 22.04 • systemd • UFW • Fail2ban"]
        EXP["Exporters<br/>cAdvisor • Nginx • MySQL • Redis • Node"]
        PROM["Prometheus :9090<br/>7 Targets • 7 Alert Rules"]
        LOKI["Promtail ➔ Loki :3100<br/>TSDB v13 • JSON Parsing"]
        GRAF["Grafana :3000<br/>3 Auto-Provisioned Dashboards"]
        AM["Alertmanager :9093"]
        TG["Telegram Bot<br/>Firing & Resolved"]
    end

    USER -->|:80| NGX -->|:5000| APP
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

## 🧩 Services, Ports & Memory Budget

| Layer | Service | Pinned Image | Memory Cap (`mem_limit`) | Host Port |
| :--- | :--- | :--- | :--- | :--- |
| **Application** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **Application** | Flask API (Gunicorn) | `python:3.12-slim` (Multi-stage, Non-root) | `128 MB` | Internal (`5000`) |
| **Data** | MariaDB (Tuned) | `mariadb:11.4` | `256 MB` | Internal (`3306`) |
| **Data** | Redis Cache | `redis:7.4-alpine` | `64 MB` | Internal (`6379`) |
| **Data** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | — |
| **Linux / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` (SSH) |
| **Observability** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **Observability** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **Observability** | Loki + Promtail | `grafana/loki` & `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **Observability** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **Exporters** | cAdvisor + Nginx + MySQL + Redis Exporters | Official lightweight images | `~224 MB` | Internal / `8081` |

---

## 📁 Repository Structure

```text
unified-prod-sandbox/
├── .github/workflows/ci-cd.yml         # 4-stage pipeline (Lint/Test, Trivy, Build/Push, Mock Deploy)
├── ansible/
│   ├── ansible.cfg                     # Ansible config (Inventory, Roles, SSH Pipelining)
│   ├── site.yml                        # Main playbook for OS hardening & Node Exporter setup
│   ├── inventory/hosts.ini             # Target node inventory definition on port 22022
│   ├── roles/
│   │   ├── base_security/              # Non-root sudo user, SSH hardening, UFW, and Fail2ban
│   │   └── node_monitoring/            # Systemd service provisioning for Node Exporter
│   └── target-node/Dockerfile          # Lightweight Ubuntu 22.04 + systemd + SSH target container
├── app/
│   ├── nginx/nginx.conf                # Reverse proxy, JSON access logs, rate limiting & /stub_status
│   ├── mariadb/init-exporter.sql       # Auto-provisioning least-privilege MySQL exporter user
│   ├── flask/                          # Cache-Aside CRUD API + /health + /metrics + Pytest suite
│   └── backup/                         # Lightweight Cron container for compressed backups (7-day retention)
├── monitoring/
│   ├── prometheus/                     # 7 scrape targets & 7 warning/critical alert rules
│   ├── alertmanager/alertmanager.yml   # Alert routing to Telegram Bot (Firing & Resolved)
│   ├── loki/loki-config.yml            # TSDB storage engine (Schema v13) with 48h retention
│   ├── promtail/promtail-config.yml    # Docker service discovery log shipping & Nginx JSON parsing
│   └── grafana/provisioning/           # Auto-provisioned datasources & 3 JSON dashboards
├── scenarios/.gitkeep                  # Extensible workspace for Chaos Engineering & SRE failure drills
├── docs/screenshots/                   # Evidence screenshots (Grafana, Prometheus, Telegram, CI/CD)
├── docker-compose.yml                  # Full stack orchestration with isolated networks, healthchecks & limits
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
| **Application API** | `http://localhost/health` & `http://localhost/api/items` | Healthcheck & CRUD endpoints |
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

## 🧪 Extensible Workspace for SRE & Chaos Drills (`scenarios/`)

The `scenarios/` directory is intentionally structured as an extensible **Failure Injection Lab** built directly on top of this stack, covering real-world incident simulations such as:

* Injecting memory pressure to trigger `ContainerHighMemory` alerts prior to `OOMKilled`
* Simulating `systemd` service failures or disk saturation on `target-node`
* Performing point-in-time MariaDB recovery from compressed backups in `db_backups`
* Inducing `5xx` error spikes and correlating Prometheus latency metrics with Loki JSON logs

---

## 🛠️ Engineering Decisions & Troubleshooting (RCA)

* **Running a Real Linux Target on WSL Without Heavy VMs (Model A):**
  Instead of 2–4 GB virtual machines, a container based on `geerlingguy/docker-ubuntu2204-ansible` with full `systemd` and SSH on port `22022` was adopted. This keeps RAM usage under 200 MB while avoiding Hyper-V reserved port range conflicts on Windows.
* **Tuning MariaDB for 8 GB RAM Hosts:**
  Configured `--innodb-buffer-pool-size=64M` and `--max-connections=50` so MariaDB operates at ~85 MB RAM, keeping the entire 15-container stack under 1 GB during normal operation.
* **Resolving `world-writable` Config & SSH Key Permissions on WSL:**
  Windows-mounted paths in WSL (`/mnt/...`) carry `0777` permissions. Exporting `ANSIBLE_CONFIG` explicitly and copying the private key to `/tmp` with `chmod 600` resolves permission rejections, while defining the key path in `ansible.cfg` (rather than `hosts.ini`) allows `--private-key` CLI overrides.
* **Secret-Free Telegram Credential Injection in Alertmanager:**
  Because Alertmanager does not natively expand environment variables inside YAML configs, a lightweight `sed` entrypoint wrapper injects `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` at container startup, keeping sensitive tokens completely out of Git history.
