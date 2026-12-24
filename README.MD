# Unified Production Sandbox

> زبان: [English](README.en.md) | **فارسی**

[![CI/CD Pipeline](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-16%20Containers-2496ED?style=flat-square&logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Ubuntu%2022.04-EE0000?style=flat-square&logo=ansible&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-Metrics%20%26%20Alerts-E6522C?style=flat-square&logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Provisioned%20Dashboards-F46800?style=flat-square&logo=grafana&logoColor=white)
![Loki](https://img.shields.io/badge/Loki-Centralized%20Logs-F5A800?style=flat-square&logo=grafana&logoColor=white)
![Trace Visualizer](https://img.shields.io/badge/Trace%20Visualizer-React%20%7C%20FastAPI-10B981?style=flat-square)

یک آزمایشگاه محلی برای تمرین DevOps، SRE و تزریق خطا که بدون نیاز به سرور ابری یا سیستم سنگین، روی لپ‌تاپ معمولی اجرا می‌شود. کل پروژه شامل ۱۶ کانتینر با ایمیج‌های نسخه‌قفل‌شده و محدودیت حافظه (`mem_limit`) است و در حالت عادی زیر ۱ گیگابایت رم مصرف می‌کند.

اجزای اصلی این مخزن:

* **وب‌استک و بکاپ:** Nginx، Flask با Gunicorn، MariaDB، Redis و یک کانتینر سبک Cron برای بکاپ‌گیری فشرده از دیتابیس.
* **بصری‌ساز ردیابی درخواست (`trace-visualizer`):** یک ابزار تعاملی با FastAPI و React که درخواست‌های دارای `X-Trace-ID` را از طریق Nginx ارسال می‌کند، مسیر موفقیت یا خطا را زنده نشان می‌دهد و لاگ‌های مرتبط را از Loki می‌خواند. رابط کاربری آن هم فارسی و هم انگلیسی است.
* **سرور لینوکسی سخت‌سازی‌شده:** یک کانتینر Ubuntu 22.04 با `systemd` و SSH که توسط Ansible پیکربندی و امن‌سازی می‌شود.
* **مانیتورینگ و هشداردهی:** Prometheus، Loki، Promtail، Grafana و Alertmanager متصل به ربات تلگرام.
* **پایپ‌لاین CI/CD:** یک ورک‌فلو ۴ مرحله‌ای در GitHub Actions شامل Flake8، Pytest، Hadolint، اسکن امنیتی Trivy، انتشار ایمیج و Smoke Test.

---

## معماری سیستم و ایزولاسیون شبکه

ترافیک سرویس‌ها در ۳ شبکه مجزا تفکیک شده است. شبکه دیتابیس (`backend-net`) با گزینه `internal: true` تنظیم شده تا هیچ دسترسی مستقیمی از بیرون به MariaDB و Redis وجود نداشته باشد. سرویس `trace-visualizer` هم با الگوی Observer فقط به `frontend-net` و `monitoring-net` متصل است.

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

## بصری‌ساز ردیابی درخواست

سرویس `trace-visualizer` روی پورت `8080` بالا می‌آید و مثل یک کلاینت واقعی به استک درخواست می‌فرستد تا رفتار لایه‌ها و لاگ‌ها را کنار هم ببینید:

* **ردیابی با `X-Trace-ID`:** برای هر درخواست یک هدر یکتا با فرمت `trc-<8-hex>` ساخته می‌شود که در لاگ‌های JSON مربوط به Nginx و Flask ثبت می‌گردد. پس از ۱.۵ ثانیه، لاگ‌های متناظر به‌صورت خودکار از Loki خوانده و هایلایت می‌شوند.
* **نقشه زنده توپولوژی:** مسیر حرکت پکت را با رنگ سبز برای Cache HIT، نارنجی برای Cache MISS و قرمز روی دقیق‌ترین لایه خراب (`Conn Refused`، `429`، `502`، `504`، `503 Redis`، `503 MariaDB`) به همراه زمان پاسخ هر لایه نمایش می‌دهد.
* **بررسی نودها و حالت تمرین کور (Blind Debug):** با کلیک روی هر نود می‌توانید هدرهای واقعی HTTP، تاخیر لایه و نکات عیب‌یابی را ببینید. هنگام بروز خطا، پنل Blind Debug بسته می‌ماند تا اول خودتان مشکل را حدس بزنید و بعد سراغ دستورات ترمینال بروید.
* **رابط کاربری دوزبانه:** تغییر آنی بین فارسی و انگلیسی از نوار بالا که در `localStorage` ذخیره می‌شود.

### ۴ سناریوی آماده برای تست

| سناریو | رفتار مورد انتظار | هدف تمرین |
| :--- | :--- | :--- |
| **Normal (Cache Aside)** | کلیک اول `MISS` و کوئری به MariaDB؛ کلیک دوم زیر ۱۵ ثانیه `HIT` مستقیم از Redis. | دیدن عملکرد Cache Aside و کاهش تاخیر با Redis. |
| **Force DB** | دور زدن Redis و کوئری مستقیم به MariaDB. | مقایسه زمان پاسخ دیتابیس با حالت کش‌شده. |
| **Burst Test (429)** | ارسال ۱۵ درخواست همزمان با `asyncio.gather` برای فعال شدن `limit_req` در Nginx. | تست عملی محدودیت نرخ درخواست در لایه لبه قبل از رسیدن بار به Flask. |
| **Slow Timeout (504)** | ایجاد تاخیر ۶.۵ ثانیه‌ای در Flask که از `proxy_read_timeout` پنج‌ثانیه‌ای Nginx بیشتر است. | تولید واقعی خطای `504 Gateway Timeout` و ردیابی آن در Loki. |

### تصاویر بصری‌ساز

#### رابط فارسی: حالت Cache MISS و لاگ زنده Loki
![Trace Visualizer Persian Cache MISS](docs/screenshots/08-trace-visualizer-fa-miss.png)

#### تست رگباری ۴۲۹ و حالت تمرین کور
![Trace Visualizer Persian 429 Rate Limit and Blind Debug](docs/screenshots/09-trace-visualizer-fa-429-blind-debug.png)

#### رابط انگلیسی بصری‌ساز
![Trace Visualizer English Cache MISS](docs/screenshots/07-trace-visualizer-en-miss.png)

---

## سرویس‌ها، پورت‌ها و سقف حافظه

| لایه | سرویس | ایمیج | سقف رم (`mem_limit`) | پورت محلی |
| :--- | :--- | :--- | :---: | :---: |
| **اپلیکیشن** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **اپلیکیشن** | Flask API (Gunicorn) | `python:3.12-slim` (Multi stage, Non root) | `128 MB` | داخلی `5000` |
| **داده** | MariaDB | `mariadb:11.4` | `256 MB` | داخلی `3306` |
| **داده** | Redis Cache | `redis:7.4-alpine` | `64 MB` | داخلی `6379` |
| **داده** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | ندارد |
| **لینوکس / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` |
| **بصری‌سازی** | Trace Visualizer | `node:20-alpine` + `python:3.12-slim` (Non root) | `128 MB` | `8080` |
| **مانیتورینگ** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **مانیتورینگ** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **مانیتورینگ** | Loki + Promtail | `grafana/loki` و `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **مانیتورینگ** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **اکسپورترها** | cAdvisor، Nginx، MySQL، Redis | ایمیج‌های سبک رسمی | `~224 MB` | داخلی / `8081` |

---

## ساختار مخزن

```text
unified-prod-sandbox/
├── .github/workflows/ci-cd.yml         # پایپ‌لاین ۴ مرحله‌ای (Lint، Pytest، Hadolint، Trivy، Smoke)
├── ansible/
│   ├── ansible.cfg                     # تنظیمات Ansible
│   ├── site.yml                        # پلی‌بوک اصلی سخت‌سازی و نصب Node Exporter
│   ├── inventory/hosts.ini             # تعریف target-node روی پورت 22022
│   ├── roles/
│   │   ├── base_security/              # کاربر غیر root، سخت‌سازی SSH، UFW و Fail2ban
│   │   └── node_monitoring/            # سرویس systemd برای Node Exporter
│   └── target-node/Dockerfile          # کانتینر Ubuntu 22.04 با systemd و SSH
├── app/
│   ├── nginx/nginx.conf                # Reverse Proxy، هدر X-Trace-ID، لاگ JSON، Rate Limit و /stub_status
│   ├── mariadb/init-exporter.sql       # ساخت یوزر کم‌دسترسی برای اکسپورتر MySQL
│   ├── flask/                          # API با الگوی Cache Aside، مسیر /api/trace، لاگ JSON و Pytest
│   └── backup/                         # کانتینر Cron برای بکاپ فشرده با نگهداری ۷ روزه
├── trace-visualizer/
│   ├── Dockerfile                      # بیلد چندمرحله‌ای با کاربر غیر root و Healthcheck
│   ├── backend/                        # موتور Probe با FastAPI، تحلیلگر خطا و کلاینت Loki
│   └── frontend/                       # رابط کاربری دوزبانه با React، Tailwind و Framer Motion
├── monitoring/
│   ├── prometheus/                     # ۷ تارگت اسکریپ و ۷ قانون هشدار
│   ├── alertmanager/alertmanager.yml   # ارسال هشدارها به ربات تلگرام
│   ├── loki/loki-config.yml            # موتور TSDB v13 با نگهداری ۴۸ ساعته
│   ├── promtail/promtail-config.yml    # جمع‌آوری لاگ کانتینرها و پارس JSON لاگ Nginx
│   └── grafana/provisioning/           # لود خودکار Datasourceها و ۳ داشبورد JSON
├── scenarios/                          # ۱۲ سناریوی مستند تزریق خطا و عیب‌یابی SRE
├── docs/screenshots/                   # تصاویر داشبوردها، بصری‌ساز، تلگرام و CI/CD
├── docker-compose.yml                  # ارکستراسیون ۱۶ سرویس با شبکه‌های ایزوله و محدودیت رم
└── .env.example                        # الگوی متغیرهای محیطی بدون رمز و توکن واقعی
```

---

## راه‌اندازی سریع

### ۱. کلون مخزن، ساخت `.env` و تولید کلید SSH

```bash
git clone https://github.com/arian-0058/unified-prod-sandbox.git
cd unified-prod-sandbox

cp .env.example .env
# در صورت تمایل برای دریافت هشدارهای تلگرام، مقادیر TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID را در .env وارد کنید.

ssh-keygen -t ed25519 -f ansible/target-node/id_ed25519 -N "" -C "sandbox-ansible-key"
```

### ۲. اجرای کل استک

```bash
docker compose up -d --build
docker compose ps
```

### ۳. سخت‌سازی سرور لینوکسی و نصب Node Exporter با Ansible

```bash
cd ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

# روی WSL یا ویندوز برای رعایت پرمیشن 600، کلید را به /tmp کپی کنید:
cp target-node/id_ed25519 /tmp/sandbox_ed25519 && chmod 600 /tmp/sandbox_ed25519

ansible all -m ping --private-key /tmp/sandbox_ed25519
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519

# اجرای دوم برای بررسی Idempotence (changed=0, failed=0):
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519
```

### ۴. آدرس سرویس‌ها و داشبوردها

| سرویس | آدرس | توضیحات |
| :--- | :--- | :--- |
| **Trace Visualizer** | `http://localhost:8080` | نقشه زنده توپولوژی، ۴ سناریوی تست و لاگ Loki |
| **API اپلیکیشن** | `http://localhost/health` و `http://localhost/api/trace` | سلامت سرویس، CRUD و ردیابی درخواست |
| **Grafana** | `http://localhost:3000` | ورود با `admin` / `admin` (پوشه `Sandbox Observability`) |
| **Prometheus** | `http://localhost:9090/targets` و `http://localhost:9090/alerts` | ۷ تارگت فعال و قوانین هشدار |
| **Alertmanager** | `http://localhost:9093` | مدیریت هشدارهای فعال |
| **cAdvisor** | `http://localhost:8081` | مصرف لحظه‌ای منابع کانتینرها |

---

## تصاویر مانیتورینگ، هشداردهی و CI/CD

### وضعیت تارگت‌های Prometheus
![Prometheus Targets](docs/screenshots/04-prometheus-targets.png)

### داشبوردهای Grafana

#### ترافیک و اپلیکیشن
![Grafana Traffic and App Dashboard](docs/screenshots/01-dashboard-traffic-app.png)

#### سلامت دیتابیس‌ها
![Grafana Databases Health Dashboard](docs/screenshots/02-dashboard-databases.png)

#### زیرساخت، کانتینرها و لاگ‌ها
![Grafana Infrastructure and Logs Dashboard](docs/screenshots/03-dashboard-infra-logs.png)

### هشدار تلگرام و پایپ‌لاین GitHub Actions

#### هشدار قطعی و بازیابی Redis در تلگرام
![Telegram Alerts](docs/screenshots/05-telegram-alerts.png.jpg)

#### پایپ‌لاین GitHub Actions
![GitHub Actions CI/CD Green](docs/screenshots/06-github-actions-green.png.png)

---

## تمرین‌های SRE و Chaos (`scenarios/`)

در پوشه `scenarios/` ۱۲ سناریوی واقعی تزریق خطا و تحلیل علت ریشه‌ای قرار دارد که مستقیماً روی همین استک اجرا می‌شوند؛ از جمله OOM در Redis، پر شدن `max_connections` در MariaDB، توقف خاموش Promtail، قفل متادیتا، محدودیت CPU کانتینر و اختلال Workerهای Gunicorn.

---

## نکات مهندسی

* **اجرای سرور لینوکسی روی WSL بدون VM سنگین:** به‌جای ماشین‌های مجازی ۲ تا ۴ گیگابایتی، از کانتینر `geerlingguy/docker-ubuntu2204-ansible` با `systemd` و SSH روی پورت `22022` استفاده شده است تا مصرف رم زیر ۲۰۰ مگابایت بماند و با پورت‌های رزروشده Hyper V در ویندوز تداخل نکند.
* **تنظیم MariaDB برای سیستم‌های ۸ گیگابایتی:** با تنظیم `--innodb-buffer-pool-size=64M` و `--max-connections=50` مصرف رم MariaDB حدود ۸۵ مگابایت نگه داشته شده تا کل ۱۶ کانتینر زیر ۱ گیگابایت رم کار کنند.
* **ایزولاسیون Trace Visualizer:** این سرویس هیچ دسترسی به `backend-net` ندارد و تمام درخواست‌ها را از مسیر Nginx می‌فرستد تا مرز واقعی شبکه‌ها حفظ شود.
* **نبود توکن در تاریخچه گیت:** برای Alertmanager یک اسکریپت `entrypoint` با `sed` نوشته شده که هنگام اجرا مقادیر `TELEGRAM_BOT_TOKEN` و `TELEGRAM_CHAT_ID` را تزریق می‌کند.