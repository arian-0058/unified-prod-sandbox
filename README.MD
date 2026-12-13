# 🚀 Unified Production Sandbox
> 🌐 **Language:** [English](README.en.md) | **فارسی (Persian)**
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-15%20Containers-2496ED?style=flat-square&logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Hardened%20Linux-EE0000?style=flat-square&logo=ansible&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-Metrics%20%26%20Alerts-E6522C?style=flat-square&logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Provisioned%20Dashboards-F46800?style=flat-square&logo=grafana&logoColor=white)
![Loki](https://img.shields.io/badge/Loki-Centralized%20Logs-F5A800?style=flat-square&logo=grafana&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI%2FCD-4--Stage%20Pipeline-2088FF?style=flat-square&logo=github-actions&logoColor=white)

یک بستر پروداکشن یکپارچه، سبک و آماده برای آزمایش‌های **DevOps / SRE / Chaos Engineering** که کل چرخه یک سرویس واقعی را در کنار هم اجرا می‌کند:

* **وب‌استک ۴ لایه‌ای** (Nginx + Flask/Gunicorn + MariaDB + Redis) به همراه **بکاپ خودکار Cron**
* **سرور لینوکسی واقعی** (Ubuntu 22.04 + `systemd` + SSH) سخت‌سازی‌شده با **Ansible**
* **استک کامل Observability** شامل **Prometheus، Loki، Promtail، Grafana و Alertmanager** با هشداردهی زنده در تلگرام
* **پایپ‌لاین ۴ مرحله‌ای CI/CD** در GitHub Actions شامل Lint، تست واحد، اسکن امنیتی Trivy، ساخت ایمیج و Smoke Test

تمامی **۱۵ کانتینر** پروژه با ایمیج‌های سبک و نسخه‌قفل‌شده (**Pinned Versions**)، تفکیک شبکه‌های ایزوله و محدودیت صریح حافظه (`mem_limit`) طراحی شده‌اند تا کل استک روی سیستم‌های ۸ گیگابایت رم با مصرف واقعی **زیر ۱ گیگابایت** بدون لگ اجرا شود.

---

## 🏗️ معماری سیستم و شبکه‌های ایزوله (Architecture)

ترافیک و دسترسی سرویس‌ها در **۳ شبکه مجزا** تفکیک شده‌اند؛ شبکه لایه داده (`backend-net`) با گزینه `internal: true` کاملاً از دسترسی مستقیم بیرونی ایزوله است:

```mermaid
graph LR
# 🚀 Unified Production Sandbox
> 🌐 **Language:** [English](README.en.md) | **فارسی (Persian)**
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-15%20Containers-2496ED?style=flat-square&logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Hardened%20Linux-EE0000?style=flat-square&logo=ansible&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-Metrics%20%26%20Alerts-E6522C?style=flat-square&logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Provisioned%20Dashboards-F46800?style=flat-square&logo=grafana&logoColor=white)
![Loki](https://img.shields.io/badge/Loki-Centralized%20Logs-F5A800?style=flat-square&logo=grafana&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI%2FCD-4--Stage%20Pipeline-2088FF?style=flat-square&logo=github-actions&logoColor=white)

یک بستر پروداکشن یکپارچه، سبک و آماده برای آزمایش‌های **DevOps / SRE / Chaos Engineering** که کل چرخه یک سرویس واقعی را در کنار هم اجرا می‌کند:

* **وب‌استک ۴ لایه‌ای** (Nginx + Flask/Gunicorn + MariaDB + Redis) به همراه **بکاپ خودکار Cron**
* **سرور لینوکسی واقعی** (Ubuntu 22.04 + `systemd` + SSH) سخت‌سازی‌شده با **Ansible**
* **استک کامل Observability** شامل **Prometheus، Loki، Promtail، Grafana و Alertmanager** با هشداردهی زنده در تلگرام
* **پایپ‌لاین ۴ مرحله‌ای CI/CD** در GitHub Actions شامل Lint، تست واحد، اسکن امنیتی Trivy، ساخت ایمیج و Smoke Test

تمامی **۱۵ کانتینر** پروژه با ایمیج‌های سبک و نسخه‌قفل‌شده (**Pinned Versions**)، تفکیک شبکه‌های ایزوله و محدودیت صریح حافظه (`mem_limit`) طراحی شده‌اند تا کل استک روی سیستم‌های ۸ گیگابایت رم با مصرف واقعی **زیر ۱ گیگابایت** بدون لگ اجرا شود.

---

## 🏗️ معماری سیستم و شبکه‌های ایزوله (Architecture)

ترافیک و دسترسی سرویس‌ها در **۳ شبکه مجزا** تفکیک شده‌اند؛ شبکه لایه داده (`backend-net`) با گزینه `internal: true` کاملاً از دسترسی مستقیم بیرونی ایزوله است:

```mermaid
graph LR
    subgraph "External / CI-CD"
        USER[Client / Load Test]
        GH[GitHub Actions CI/CD<br/>Lint • Pytest • Trivy • Push • Smoke]
        ANS[Ansible Control Node<br/>WSL / Linux]
    end

    subgraph "frontend-net"
        NGX[Nginx Reverse Proxy :80<br/>JSON Logs • Rate Limit]
        APP[Flask API + Gunicorn :5000<br/>CRUD • Cache-Aside • /metrics]
    end

    subgraph "backend-net (internal: true)"
        DB[(MariaDB 11.4 :3306<br/>Tuned 64M Buffer Pool)]
        RD[(Redis 7.4 :6379<br/>LRU Cache)]
        BKP[DB Cron Backup<br/>mysqldump .sql.gz]
    end

    subgraph "monitoring-net"
        LNX[Linux Target Node :22022<br/>Ubuntu 22.04 • systemd • UFW • Fail2ban]
        EXP[Exporters<br/>cAdvisor • Nginx • MySQL • Redis • Node]
        PROM[Prometheus :9090<br/>7 Targets • 7 Alert Rules]
        LOKI[Promtail ➔ Loki :3100<br/>TSDB v13 • JSON Parsing]
        GRAF[Grafana :3000<br/>3 Auto-Provisioned Dashboards]
        AM[Alertmanager :9093]
        TG[Telegram Bot<br/>Firing & Resolved]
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

## 🧩 جدول سرویس‌ها، پورت‌ها و بودجه حافظه (RAM Budget)

| لایه | سرویس | ایمیج (Pinned) | سقف رم (`mem_limit`) | پورت محلی |
| :--- | :--- | :--- | :---: | :---: |
| **اپلیکیشن** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **اپلیکیشن** | Flask API (Gunicorn) | `python:3.12-slim` (Multi-stage, Non-root) | `128 MB` | داخلی (`5000`) |
| **داده** | MariaDB (Tuned) | `mariadb:11.4` | `256 MB` | داخلی (`3306`) |
| **داده** | Redis Cache | `redis:7.4-alpine` | `64 MB` | داخلی (`6379`) |
| **داده** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | — |
| **لینوکس / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` (SSH) |
| **مانیتورینگ** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **مانیتورینگ** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **مانیتورینگ** | Loki + Promtail | `grafana/loki` & `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **مانیتورینگ** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **اکسپورترها** | cAdvisor + Nginx + MySQL + Redis Exporters | نسخه‌های سبک رسمی | `~224 MB` | داخلی / `8081` |

---

## 📁 ساختار مخزن (Repository Tree)

```text
unified-prod-sandbox/
```

---

## 🧩 جدول سرویس‌ها، پورت‌ها و بودجه حافظه (RAM Budget)

| لایه | سرویس | ایمیج (Pinned) | سقف رم (`mem_limit`) | پورت محلی |
| :--- | :--- | :--- | :---: | :---: |
| **اپلیکیشن** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **اپلیکیشن** | Flask API (Gunicorn) | `python:3.12-slim` (Multi-stage, Non-root) | `128 MB` | داخلی (`5000`) |
| **داده** | MariaDB (Tuned) | `mariadb:11.4` | `256 MB` | داخلی (`3306`) |
| **داده** | Redis Cache | `redis:7.4-alpine` | `64 MB` | داخلی (`6379`) |
| **داده** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | — |
| **لینوکس / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` (SSH) |
| **مانیتورینگ** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **مانیتورینگ** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **مانیتورینگ** | Loki + Promtail | `grafana/loki` & `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **مانیتورینگ** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **اکسپورترها** | cAdvisor + Nginx + MySQL + Redis Exporters | نسخه‌های سبک رسمی | `~224 MB` | داخلی / `8081` |

---

## 📁 ساختار مخزن (Repository Tree)

```text
unified-prod-sandbox/
├── .github/workflows/ci-cd.yml         # پایپ‌لاین ۴ مرحله‌ای (Lint/Test, Trivy, Build/Push, Mock Deploy)
├── ansible/
│   ├── ansible.cfg                     # تنظیمات Ansible (Inventory, Roles, Pipelining)
│   ├── site.yml                        # پلی‌بوک اصلی سخت‌سازی و نصب Node Exporter
│   ├── inventory/hosts.ini             # تعریف target-node روی پورت 22022
│   ├── roles/
│   │   ├── base_security/              # کاربر غیر root، سخت‌سازی SSH، UFW و Fail2ban
│   │   └── node_monitoring/            # نصب سرویس systemd برای Node Exporter
│   └── target-node/Dockerfile          # سرور لینوکسی سبک Ubuntu 22.04 + systemd + SSH
├── app/
│   ├── nginx/nginx.conf                # Reverse Proxy، لاگ JSON، Rate Limit و /stub_status
│   ├── mariadb/init-exporter.sql       # ساخت خودکار یوزر کم‌دسترسی (Least Privilege) برای اکسپورتر
│   ├── flask/                          # API مدیریت آیتم‌ها (Cache-Aside) + /health + /metrics + Pytest
│   └── backup/                         # کانتینر سبک Cron برای بکاپ‌گیری فشرده با Retention ۷ فایل
├── monitoring/
│   ├── prometheus/                     # اسکریپ ۷ تارگت و ۷ قانون هشداردهی در سطوح warning/critical
│   ├── alertmanager/alertmanager.yml   # مسیریابی هشدارها به ربات تلگرام (Firing/Resolved)
│   ├── loki/loki-config.yml            # موتور TSDB (Schema v13) با Retention ۴۸ ساعته
│   ├── promtail/promtail-config.yml    # جمع‌آوری خودکار لاگ کانتینرها و پارس JSON لاگ Nginx
│   └── grafana/provisioning/           # لود خودکار Datasources و ۳ داشبورد تخصصی JSON
├── scenarios/.gitkeep                  # فضای توسعه‌پذیر برای اسکریپت‌های تزریق خطا (Chaos/SRE Labs)
├── docs/screenshots/                   # تصاویر داشبوردها، تارگت‌ها، هشدارها و CI/CD
├── docker-compose.yml                  # ارکستراسیون کامل با شبکه‌های ایزوله، Healthcheck و mem_limit
└── .env.example                        # الگوی متغیرهای محیطی (بدون رمز و توکن واقعی)
```

---

## 💻 راهنمای راه‌اندازی سریع (Quick Start)

### ۱. کلون مخزن، ساخت `.env` و تولید کلید SSH

```bash
git clone https://github.com/arian-0058/unified-prod-sandbox.git
```

---

## 💻 راهنمای راه‌اندازی سریع (Quick Start)

### ۱. کلون مخزن، ساخت `.env` و تولید کلید SSH

```bash
git clone https://github.com/arian-0058/unified-prod-sandbox.git
cd unified-prod-sandbox

cp .env.example .env
# (اختیاری) برای دریافت هشدارهای تلگرام، TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID را در .env وارد کنید.

ssh-keygen -t ed25519 -f ansible/target-node/id_ed25519 -N "" -C "sandbox-ansible-key"
```

### ۲. بالا آوردن کل استک با یک دستور

```bash
docker compose up -d --build
```

### ۲. بالا آوردن کل استک با یک دستور

```bash
docker compose up -d --build
docker compose ps
```

### ۳. سخت‌سازی سرور لینوکسی و نصب Node Exporter با Ansible

```bash
cd ansible
```

### ۳. سخت‌سازی سرور لینوکسی و نصب Node Exporter با Ansible

```bash
cd ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

# روی WSL/Windows کلید را برای رعایت پرمیشن 600 به /tmp کپی کنید:
cp target-node/id_ed25519 /tmp/sandbox_ed25519 && chmod 600 /tmp/sandbox_ed25519

ansible all -m ping --private-key /tmp/sandbox_ed25519
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519


# اجرای دوم برای اثبات Idempotence (changed=0, failed=0):
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519
```

### ۴. دسترسی به سرویس‌ها و داشبوردها

| سرویس | آدرس دسترسی | اطلاعات ورود / توضیحات |
| :--- | :--- | :--- |
| **API اپلیکیشن** | `http://localhost/health` و `http://localhost/api/items` | اندپوینت سلامت و CRUD آیتم‌ها |
| **Grafana** | `http://localhost:3000` | `admin` / `admin` ← پوشه `Sandbox Observability` |
| **Prometheus** | `http://localhost:9090/targets` و `http://localhost:9090/alerts` | وضعیت ۷ تارگت و قوانین هشدار |
| **Alertmanager** | `http://localhost:9093` | مدیریت و وضعیت هشدارهای فعال |
| **cAdvisor** | `http://localhost:8081` | مصرف لحظه‌ای منابع کانتینرها |

---

## 📊 پیش‌نمایش داشبوردها، هشداردهی و CI/CD

### ۱. وضعیت تارگت‌های Prometheus (هر ۷ تارگت UP)

![Prometheus Targets](docs/screenshots/04-prometheus-targets.png)

---

### ۲. داشبوردهای تخصصی Grafana (Provisioning as Code)

#### ترافیک و اپلیکیشن (Golden Signals)
![Grafana Traffic and App Dashboard](docs/screenshots/01-dashboard-traffic-app.png)

#### سلامت دیتابیس‌ها (MariaDB & Redis)
![Grafana Databases Health Dashboard](docs/screenshots/02-dashboard-databases.png)

#### زیرساخت، کانتینرها و لاگ جامع
![Grafana Infrastructure and Logs Dashboard](docs/screenshots/03-dashboard-infra-logs.png)

---

### ۳. هشداردهی زنده تلگرام (Firing / Resolved) و پایپ‌لاین سبز GitHub Actions

#### هشدار قطعی و بازیابی Redis در تلگرام
![Telegram Alerts](docs/screenshots/05-telegram-alerts.png.jpg)

#### پایپ‌لاین ۴ مرحله‌ای GitHub Actions
![GitHub Actions CI/CD Green](docs/screenshots/06-github-actions-green.png.png)

---

## 🧪 فضای توسعه‌پذیر برای تمرین‌های SRE و Chaos (`scenarios/`)

پوشه `scenarios/` به صورت هدفمند در ساختار مخزن پیش‌بینی شده تا به عنوان آزمایشگاه تزریق خطا (**Failure Injection**) روی همین بستر یکپارچه عمل کند؛ از جمله سناریوهای آینده مانند:

* تزریق فشار حافظه و مشاهده هشدار `ContainerHighMemory` پیش از `OOMKilled`
* شبیه‌سازی اختلال سرویس `systemd` یا پر شدن دیسک روی `target-node`
* تست بازیابی بکاپ فشرده MariaDB از ولوم `db_backups`
* ایجاد خطاهای `5xx` و تحلیل همزمان متریک Latency در Prometheus و لاگ JSON در Loki

---

## 🛠️ تصمیمات مهندسی و عیب‌یابی (Engineering Decisions & Troubleshooting)

* **اجرای سرور لینوکسی واقعی روی WSL بدون ماشین مجازی سنگین (Model A):**
  به جای VMهای ۲ تا ۴ گیگابایتی، از کانتینر مبتنی بر `geerlingguy/docker-ubuntu2204-ansible` با `systemd` و SSH واقعی روی پورت `22022` استفاده شد تا هم مصرف رم زیر ۲۰۰ مگابایت بماند و هم با بازه پورت‌های رزروشده Hyper-V در ویندوز تداخل ایجاد نشود.
* **بهینه‌سازی MariaDB برای سیستم‌های ۸ گیگابایت رم:**
  مقادیر `--innodb-buffer-pool-size=64M` و `--max-connections=50` تنظیم شد تا مصرف رم MariaDB حدود ۸۵ مگابایت باقی بماند و کل ۱۵ کانتینر در حالت عادی زیر ۱ گیگابایت رم مصرف کنند.
* **رفع محدودیت `world-writable` و پرمیشن کلید SSH در WSL:**
  فایل‌سیستم مانت‌شده ویندوز در WSL (`/mnt/...`) پرمیشن `0777` دارد؛ به همین دلیل `ansible.cfg` با متغیر `ANSIBLE_CONFIG` صراحتاً معرفی و کلید خصوصی با `chmod 600` در `/tmp` استفاده شد. همچنین مسیر کلید به جای `hosts.ini` (که اولویت بالاتری دارد) در `ansible.cfg` قرار گرفت تا فلگ `--private-key` قابل جایگزینی باشد.
* **تزریق امن متغیرهای تلگرام در Alertmanager:**
  از آنجایی که Alertmanager به صورت بومی از متغیرهای محیطی در فایل YAML پشتیبانی نمی‌کند، از الگوی `entrypoint` با `sed` برای جایگزینی `TELEGRAM_BOT_TOKEN` و `TELEGRAM_CHAT_ID` هنگام اجرا استفاده شد تا هیچ توکنی وارد تاریخچه گیت نشود.

```

### ۴. دسترسی به سرویس‌ها و داشبوردها

| سرویس | آدرس دسترسی | اطلاعات ورود / توضیحات |
| :--- | :--- | :--- |
| **API اپلیکیشن** | `http://localhost/health` و `http://localhost/api/items` | اندپوینت سلامت و CRUD آیتم‌ها |
| **Grafana** | `http://localhost:3000` | `admin` / `admin` ← پوشه `Sandbox Observability` |
| **Prometheus** | `http://localhost:9090/targets` و `http://localhost:9090/alerts` | وضعیت ۷ تارگت و قوانین هشدار |
| **Alertmanager** | `http://localhost:9093` | مدیریت و وضعیت هشدارهای فعال |
| **cAdvisor** | `http://localhost:8081` | مصرف لحظه‌ای منابع کانتینرها |

---

## 📊 پیش‌نمایش داشبوردها، هشداردهی و CI/CD

### ۱. وضعیت تارگت‌های Prometheus (هر ۷ تارگت UP)

![Prometheus Targets](docs/screenshots/04-prometheus-targets.png)

---

### ۲. داشبوردهای تخصصی Grafana (Provisioning as Code)

#### ترافیک و اپلیکیشن (Golden Signals)
![Grafana Traffic and App Dashboard](docs/screenshots/01-dashboard-traffic-app.png)

#### سلامت دیتابیس‌ها (MariaDB & Redis)
![Grafana Databases Health Dashboard](docs/screenshots/02-dashboard-databases.png)

#### زیرساخت، کانتینرها و لاگ جامع
![Grafana Infrastructure and Logs Dashboard](docs/screenshots/03-dashboard-infra-logs.png)

---

### ۳. هشداردهی زنده تلگرام (Firing / Resolved) و پایپ‌لاین سبز GitHub Actions

#### هشدار قطعی و بازیابی Redis در تلگرام
![Telegram Alerts](docs/screenshots/05-telegram-alerts.png.jpg)

#### پایپ‌لاین ۴ مرحله‌ای GitHub Actions
![GitHub Actions CI/CD Green](docs/screenshots/06-github-actions-green.png.png)

---

## 🧪 فضای توسعه‌پذیر برای تمرین‌های SRE و Chaos (`scenarios/`)

پوشه `scenarios/` به صورت هدفمند در ساختار مخزن پیش‌بینی شده تا به عنوان آزمایشگاه تزریق خطا (**Failure Injection**) روی همین بستر یکپارچه عمل کند؛ از جمله سناریوهای آینده مانند:

* تزریق فشار حافظه و مشاهده هشدار `ContainerHighMemory` پیش از `OOMKilled`
* شبیه‌سازی اختلال سرویس `systemd` یا پر شدن دیسک روی `target-node`
* تست بازیابی بکاپ فشرده MariaDB از ولوم `db_backups`
* ایجاد خطاهای `5xx` و تحلیل همزمان متریک Latency در Prometheus و لاگ JSON در Loki

---

## 🛠️ تصمیمات مهندسی و عیب‌یابی (Engineering Decisions & Troubleshooting)

* **اجرای سرور لینوکسی واقعی روی WSL بدون ماشین مجازی سنگین (Model A):**
  به جای VMهای ۲ تا ۴ گیگابایتی، از کانتینر مبتنی بر `geerlingguy/docker-ubuntu2204-ansible` با `systemd` و SSH واقعی روی پورت `22022` استفاده شد تا هم مصرف رم زیر ۲۰۰ مگابایت بماند و هم با بازه پورت‌های رزروشده Hyper-V در ویندوز تداخل ایجاد نشود.
* **بهینه‌سازی MariaDB برای سیستم‌های ۸ گیگابایت رم:**
  مقادیر `--innodb-buffer-pool-size=64M` و `--max-connections=50` تنظیم شد تا مصرف رم MariaDB حدود ۸۵ مگابایت باقی بماند و کل ۱۵ کانتینر در حالت عادی زیر ۱ گیگابایت رم مصرف کنند.
* **رفع محدودیت `world-writable` و پرمیشن کلید SSH در WSL:**
  فایل‌سیستم مانت‌شده ویندوز در WSL (`/mnt/...`) پرمیشن `0777` دارد؛ به همین دلیل `ansible.cfg` با متغیر `ANSIBLE_CONFIG` صراحتاً معرفی و کلید خصوصی با `chmod 600` در `/tmp` استفاده شد. همچنین مسیر کلید به جای `hosts.ini` (که اولویت بالاتری دارد) در `ansible.cfg` قرار گرفت تا فلگ `--private-key` قابل جایگزینی باشد.
* **تزریق امن متغیرهای تلگرام در Alertmanager:**
  از آنجایی که Alertmanager به صورت بومی از متغیرهای محیطی در فایل YAML پشتیبانی نمی‌کند، از الگوی `entrypoint` با `sed` برای جایگزینی `TELEGRAM_BOT_TOKEN` و `TELEGRAM_CHAT_ID` هنگام اجرا استفاده شد تا هیچ توکنی وارد تاریخچه گیت نشود.