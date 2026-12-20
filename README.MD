#  Unified Production Sandbox

> 🌐 **زبان:** [English](README.en.md) | **فارسی**

[![CI/CD Pipeline](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/arian-0058/unified-prod-sandbox/actions/workflows/ci-cd.yml)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-16%20Containers-2496ED?style=flat-square&logo=docker&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Hardened%20Linux-EE0000?style=flat-square&logo=ansible&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-Metrics%20%26%20Alerts-E6522C?style=flat-square&logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Provisioned%20Dashboards-F46800?style=flat-square&logo=grafana&logoColor=white)
![Loki](https://img.shields.io/badge/Loki-Centralized%20Logs-F5A800?style=flat-square&logo=grafana&logoColor=white)
![Trace Visualizer](https://img.shields.io/badge/Trace%20Visualizer-React%20%7C%20FastAPI-10B981?style=flat-square)

یک بستر پروداکشن یکپارچه، سبک و آماده برای آزمایش‌های **DevOps، SRE و Chaos Engineering** که کل چرخه یک سرویس واقعی را در کنار هم اجرا می‌کند:

* **وب‌استک ۴ لایه‌ای** شامل Nginx، Flask با Gunicorn، MariaDB و Redis به همراه بکاپ خودکار Cron
* **بصری‌ساز تعاملی ردیابی درخواست** با نام `trace-visualizer` برای ردیابی زنده مسیر درخواست، تزریق `X-Trace-ID`، نمایش انیمیشنی خطاها و همبستگی خودکار لاگ‌ها از Loki با رابط کاربری دوزبانه
* **سرور لینوکسی واقعی** مبتنی بر Ubuntu 22.04 با `systemd` و SSH که توسط **Ansible** سخت‌سازی شده است
* **استک کامل Observability** شامل Prometheus، Loki، Promtail، Grafana و Alertmanager با هشداردهی زنده در تلگرام
* **پایپ‌لاین ۴ مرحله‌ای CI/CD** در GitHub Actions شامل Lint، تست واحد، اسکن امنیتی Trivy، ساخت ایمیج و Smoke Test

تمامی **۱۶ کانتینر** پروژه با ایمیج‌های سبک و نسخه‌قفل‌شده، شبکه‌های ایزوله و محدودیت صریح حافظه (`mem_limit`) طراحی شده‌اند تا کل استک روی سیستم‌های ۸ گیگابایت رم با مصرف واقعی **زیر ۱ گیگابایت** در حالت عادی اجرا شود.

---

## 🏗️ معماری سیستم و شبکه‌های ایزوله

ترافیک و دسترسی سرویس‌ها در **۳ شبکه مجزا** تفکیک شده‌اند. شبکه لایه داده با نام `backend-net` و تنظیم `internal: true` کاملاً از دسترسی مستقیم بیرونی ایزوله است و سرویس `trace-visualizer` با الگوی **Observer** صرفاً به `frontend-net` و `monitoring-net` متصل می‌شود:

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

## 📡 بصری‌ساز تعاملی ردیابی درخواست

سرویس `trace-visualizer` روی پورت `8080` قرار دارد و بدون دسترسی مستقیم به شبکه داخلی دیتابیس‌ها، رفتار واقعی کل استک را از دید یک کلاینت واقعی شبیه‌سازی و تحلیل می‌کند:

* **تزریق و ردیابی `X-Trace-ID`:** هر درخواست با شناسه یکتای `trc-<8-hex>` ارسال می‌شود و لاگ‌های متناظر آن در Nginx و Flask پس از ۱.۵ ثانیه به‌صورت خودکار از Loki خوانده و هایلایت می‌شوند.
* **نقشه توپولوژی زنده:** نمایش مسیر حرکت پکت با رنگ سبز برای Cache HIT، نارنجی برای Cache MISS و قرمز پالس‌دار روی دقیق‌ترین یال یا نود خراب همراه با زمان پاسخ هر لایه به میلی‌ثانیه.
* **پنل کالبدشکافی و تمرین کور:** با کلیک روی هر نود، هدرهای واقعی HTTP و راهنمای عیب‌یابی آن لایه نمایش داده می‌شود. در صورت بروز خطا، پنل Blind Debug به‌صورت پیش‌فرض بسته می‌ماند تا اول خودت خطا را تشخیص دهی و سپس دستورات واقعی ترمینال را ببینی.
* **رابط کاربری دوزبانه:** پشتیبانی کامل از انگلیسی و فارسی با دکمه تغییر زبان در نوار بالا.

### راهنمای تست ۴ سناریوی آماده

| سناریو | رفتار مورد انتظار | هدف آموزشی |
| :--- | :--- | :--- |
| **Normal · Cache-Aside** | کلیک اول `MISS` و کوئری به MariaDB؛ کلیک دوم زیر ۱۵ ثانیه `HIT` مستقیم از Redis | درک دقیق الگوی Cache-Aside و تفاوت Latency کش و دیتابیس |
| **Force DB** | دور زدن Redis و کوئری مستقیم به MariaDB | مقایسه مسیر مستقیم دیتابیس با مسیر کش‌شده |
| **Burst Test · 429** | ارسال ۱۵ درخواست همزمان و مسدود شدن درخواست‌های اضافه در Nginx با کد `429` | تست عملی `limit_req` در Nginx پیش از رسیدن بار به اپلیکیشن |
| **Slow Timeout · 504** | تأخیر ۶.۵ ثانیه‌ای Flask بیش از `proxy_read_timeout` پنج‌ثانیه‌ای Nginx | تولید واقعی `504 Gateway Timeout` و مشاهده آن در لاگ‌های Loki |

### پیش‌نمایش بصری‌ساز

#### حالت سالم Cache MISS و جریان زنده لاگ‌های Loki — رابط فارسی
![Trace Visualizer Persian Cache MISS](docs/screenshots/08-trace-visualizer-fa-miss.png)

#### تست رگباری 429 Too Many Requests و فعال شدن پنل تمرین کور
![Trace Visualizer Persian 429 Rate Limit and Blind Debug](docs/screenshots/09-trace-visualizer-fa-429-blind-debug.png)

#### رابط انگلیسی بصری‌ساز
![Trace Visualizer English Cache MISS](docs/screenshots/07-trace-visualizer-en-miss.png)

---

## 🧩 جدول سرویس‌ها، پورت‌ها و بودجه حافظه

| لایه | سرویس | ایمیج | سقف رم (`mem_limit`) | پورت محلی |
| :--- | :--- | :--- | :---: | :---: |
| **اپلیکیشن** | Nginx Reverse Proxy | `nginx:1.27-alpine` | `64 MB` | `80` |
| **اپلیکیشن** | Flask API + Gunicorn | `python:3.12-slim` · Multi-stage, Non-root | `128 MB` | داخلی `5000` |
| **داده** | MariaDB | `mariadb:11.4` | `256 MB` | داخلی `3306` |
| **داده** | Redis Cache | `redis:7.4-alpine` | `64 MB` | داخلی `6379` |
| **داده** | DB Cron Backup | `alpine:3.20` + `mariadb-client` | `32 MB` | — |
| **لینوکس / Ansible** | Linux Target Node | `geerlingguy/docker-ubuntu2204-ansible` | `192 MB` | `22022` |
| **بصری‌سازی / Probe** | Trace Visualizer | `node:20-alpine` + `python:3.12-slim` · Non-root | `128 MB` | `8080` |
| **مانیتورینگ** | Prometheus | `prom/prometheus:v2.55.1` | `256 MB` | `9090` |
| **مانیتورینگ** | Grafana | `grafana/grafana:11.2.2` | `192 MB` | `3000` |
| **مانیتورینگ** | Loki + Promtail | `grafana/loki` و `promtail:3.1.1` | `192 MB` + `64 MB` | `3100` |
| **مانیتورینگ** | Alertmanager | `prom/alertmanager:v0.27.0` | `64 MB` | `9093` |
| **اکسپورترها** | cAdvisor + Nginx + MySQL + Redis Exporters | نسخه‌های سبک رسمی | `~224 MB` | داخلی / `8081` |

---

## 📁 ساختار مخزن

```text
unified-prod-sandbox/
├── .github/workflows/ci-cd.yml         # پایپ‌لاین ۴ مرحله‌ای شامل Lint، Pytest، Hadolint، Trivy و Smoke Test
├── ansible/
│   ├── ansible.cfg                     # تنظیمات Ansible
│   ├── site.yml                        # پلی‌بوک اصلی سخت‌سازی و نصب Node Exporter
│   ├── inventory/hosts.ini             # تعریف target-node روی پورت 22022
│   ├── roles/
│   │   ├── base_security/              # کاربر غیر root، سخت‌سازی SSH، UFW و Fail2ban
│   │   └── node_monitoring/            # نصب سرویس systemd برای Node Exporter
│   └── target-node/Dockerfile          # سرور لینوکسی سبک Ubuntu 22.04 + systemd + SSH
├── app/
│   ├── nginx/nginx.conf                # Reverse Proxy، تزریق X-Trace-ID، لاگ JSON، Rate Limit و /stub_status
│   ├── mariadb/init-exporter.sql       # ساخت خودکار یوزر کم‌دسترسی برای اکسپورتر
│   ├── flask/                          # API مدیریت آیتم‌ها، اندپوینت /api/trace، لاگ JSON و تست‌های Pytest
│   └── backup/                         # کانتینر سبک Cron برای بکاپ‌گیری فشرده با نگهداری ۷ نسخه
├── trace-visualizer/
│   ├── Dockerfile                      # Multi-Stage Build با کاربر Non-root و Healthcheck
│   ├── backend/                        # موتور Probe با FastAPI، تحلیلگر خطا و کلاینت Loki
│   └── frontend/                       # رابط کاربری دوزبانه با React، Tailwind و Framer Motion
├── monitoring/
│   ├── prometheus/                     # اسکریپ ۷ تارگت و ۷ قانون هشداردهی
│   ├── alertmanager/alertmanager.yml   # مسیریابی هشدارها به ربات تلگرام
│   ├── loki/loki-config.yml            # موتور TSDB v13 با نگهداری ۴۸ ساعته
│   ├── promtail/promtail-config.yml    # جمع‌آوری خودکار لاگ کانتینرها و پارس JSON لاگ Nginx
│   └── grafana/provisioning/           # لود خودکار Datasources و ۳ داشبورد تخصصی JSON
├── scenarios/                          # ۱۲ سناریوی مستند تزریق خطا و عیب‌یابی SRE
├── docs/screenshots/                   # تصاویر داشبوردها، Trace Visualizer، هشدارها و CI/CD
├── docker-compose.yml                  # ارکستراسیون کامل ۱۶ سرویس با شبکه‌های ایزوله و mem_limit
└── .env.example                        # الگوی متغیرهای محیطی بدون رمز و توکن واقعی
```

---

## 💻 راهنمای راه‌اندازی سریع

### ۱. کلون مخزن، ساخت `.env` و تولید کلید SSH

```bash
git clone https://github.com/arian-0058/unified-prod-sandbox.git
cd unified-prod-sandbox

cp .env.example .env
# در صورت تمایل برای دریافت هشدارهای تلگرام، TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID را در .env وارد کنید.

ssh-keygen -t ed25519 -f ansible/target-node/id_ed25519 -N "" -C "sandbox-ansible-key"
```

### ۲. بالا آوردن کل استک با یک دستور

```bash
docker compose up -d --build
docker compose ps
```

### ۳. سخت‌سازی سرور لینوکسی و نصب Node Exporter با Ansible

```bash
cd ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

# روی WSL/Windows کلید را برای رعایت پرمیشن 600 به /tmp کپی کنید:
cp target-node/id_ed25519 /tmp/sandbox_ed25519 && chmod 600 /tmp/sandbox_ed25519

ansible all -m ping --private-key /tmp/sandbox_ed25519
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519

# اجرای دوم برای اثبات Idempotence:
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519
```

### ۴. دسترسی به سرویس‌ها و داشبوردها

| سرویس | آدرس دسترسی | توضیحات |
| :--- | :--- | :--- |
| **Trace Visualizer** | `http://localhost:8080` | رابط کاربری تعاملی ردیابی درخواست و لاگ زنده Loki |
| **API اپلیکیشن** | `http://localhost/health` و `http://localhost/api/trace` | اندپوینت سلامت، CRUD و ردیابی |
| **Grafana** | `http://localhost:3000` | ورود با `admin` / `admin` ← پوشه `Sandbox Observability` |
| **Prometheus** | `http://localhost:9090/targets` و `http://localhost:9090/alerts` | وضعیت ۷ تارگت و قوانین هشدار |
| **Alertmanager** | `http://localhost:9093` | مدیریت و وضعیت هشدارهای فعال |
| **cAdvisor** | `http://localhost:8081` | مصرف لحظه‌ای منابع کانتینرها |

---

## 📊 پیش‌نمایش داشبوردها، هشداردهی و CI/CD

### ۱. وضعیت تارگت‌های Prometheus

![Prometheus Targets](docs/screenshots/04-prometheus-targets.png)

### ۲. داشبوردهای تخصصی Grafana

#### ترافیک و اپلیکیشن
![Grafana Traffic and App Dashboard](docs/screenshots/01-dashboard-traffic-app.png)

#### سلامت دیتابیس‌ها
![Grafana Databases Health Dashboard](docs/screenshots/02-dashboard-databases.png)

#### زیرساخت، کانتینرها و لاگ جامع
![Grafana Infrastructure and Logs Dashboard](docs/screenshots/03-dashboard-infra-logs.png)

### ۳. هشداردهی زنده تلگرام و پایپ‌لاین سبز GitHub Actions

#### هشدار قطعی و بازیابی Redis در تلگرام
![Telegram Alerts](docs/screenshots/05-telegram-alerts.png.jpg)

#### پایپ‌لاین ۴ مرحله‌ای GitHub Actions
![GitHub Actions CI/CD Green](docs/screenshots/06-github-actions-green.png.png)

---

## 🧪 آزمایشگاه تمرین‌های SRE و Chaos (`scenarios/`)

پوشه `scenarios/` شامل ۱۲ سناریوی واقعی تزریق خطا و تحلیل علت ریشه‌ای است که مستقیماً روی همین بستر قابل اجرا هستند؛ از جمله OOM در Redis، خطای `max_connections` در MariaDB، توقف خاموش Promtail، قفل متادیتا، محدودیت CPU کانتینر و اختلال Workerهای Gunicorn.

---

## 🛠️ تصمیمات مهندسی و عیب‌یابی

* **اجرای سرور لینوکسی واقعی روی WSL بدون ماشین مجازی سنگین:** به‌جای VMهای سنگین ۲ تا ۴ گیگابایتی، از کانتینر مبتنی بر `geerlingguy/docker-ubuntu2204-ansible` با `systemd` و SSH روی پورت `22022` استفاده شد تا مصرف رم زیر ۲۰۰ مگابایت بماند و با پورت‌های رزروشده Hyper-V در ویندوز تداخل ایجاد نشود.
* **بهینه‌سازی MariaDB برای سیستم‌های ۸ گیگابایت رم:** مقادیر `--innodb-buffer-pool-size=64M` و `--max-connections=50` تنظیم شد تا مصرف رم MariaDB حدود ۸۵ مگابایت باقی بماند.
* **رعایت الگوی Observer در Trace Visualizer:** سرویس `trace-visualizer` هیچ اتصالی به `backend-net` ندارد و صرفاً از طریق Nginx ترافیک می‌فرستد تا ایزولاسیون امنیتی لایه داده حفظ شود.
* **تزریق امن متغیرهای تلگرام در Alertmanager:** از الگوی `entrypoint` با `sed` برای جایگزینی `TELEGRAM_BOT_TOKEN` و `TELEGRAM_CHAT_ID` هنگام اجرا استفاده شد تا هیچ توکنی وارد تاریخچه گیت نشود.
