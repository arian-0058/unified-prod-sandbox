🚀 Unified Production Sandboxیک بستر پروداکشن یکپارچه، سبک و آماده برای آزمایش‌های DevOps / SRE / Chaos Engineering که کل چرخه یک سرویس واقعی را در کنار هم اجرا می‌کند:وب‌استک ۴ لایه‌ای (Nginx + Flask/Gunicorn + MariaDB + Redis) به همراه بکاپ خودکار Cronسرور لینوکسی واقعی (Ubuntu 22.04 + systemd + SSH) سخت‌سازی‌شده با Ansibleاستک کامل Observability شامل Prometheus، Loki، Promtail، Grafana و Alertmanager با هشداردهی زنده در تلگرامپایپ‌لاین ۴ مرحله‌ای CI/CD در GitHub Actions شامل Lint، تست واحد، اسکن امنیتی Trivy، ساخت ایمیج و Smoke Testتمامی ۱۵ کانتینر پروژه با ایمیج‌های سبک و نسخه‌قفل‌شده (Pinned Versions)، تفکیک شبکه‌های ایزوله و محدودیت صریح حافظه (mem_limit) طراحی شده‌اند تا کل استک روی سیستم‌های ۸ گیگابایت رم با مصرف واقعی زیر ۱ گیگابایت بدون لگ اجرا شود.🏗️ معماری سیستم و شبکه‌های ایزوله (Architecture)ترافیک و دسترسی سرویس‌ها در ۳ شبکه مجزا تفکیک شده‌اند؛ شبکه لایه داده (backend-net) با گزینه internal: true کاملاً از دسترسی مستقیم بیرونی ایزوله است:graph LR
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
🧩 جدول سرویس‌ها، پورت‌ها و بودجه حافظه (RAM Budget)لایهسرویسایمیج (Pinned)سقف رم (mem_limit)پورت محلیاپلیکیشنNginx Reverse Proxynginx:1.27-alpine64 MB80اپلیکیشنFlask API (Gunicorn)python:3.12-slim (Multi-stage, Non-root)128 MBداخلی (5000)دادهMariaDB (Tuned)mariadb:11.4256 MBداخلی (3306)دادهRedis Cacheredis:7.4-alpine64 MBداخلی (6379)دادهDB Cron Backupalpine:3.20 + mariadb-client32 MB—لینوکس / AnsibleLinux Target Nodegeerlingguy/docker-ubuntu2204-ansible192 MB22022 (SSH)مانیتورینگPrometheusprom/prometheus:v2.55.1256 MB9090مانیتورینگGrafanagrafana/grafana:11.2.2192 MB3000مانیتورینگLoki + Promtailgrafana/loki & promtail:3.1.1192 MB + 64 MB3100مانیتورینگAlertmanagerprom/alertmanager:v0.27.064 MB9093اکسپورترهاcAdvisor + Nginx + MySQL + Redis Exportersنسخه‌های سبک رسمی~224 MBداخلی / 8081📁 ساختار مخزن (Repository Tree)unified-prod-sandbox/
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
💻 راهنمای راه‌اندازی سریع (Quick Start)۱. کلون مخزن، ساخت .env و تولید کلید SSHgit clone https://github.com/arian-0058/unified-prod-sandbox.git
cd unified-prod-sandbox

cp .env.example .env
# (اختیاری) برای دریافت هشدارهای تلگرام، TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID را در .env وارد کنید.

ssh-keygen -t ed25519 -f ansible/target-node/id_ed25519 -N "" -C "sandbox-ansible-key"
۲. بالا آوردن کل استک با یک دستورdocker compose up -d --build
docker compose ps
۳. سخت‌سازی سرور لینوکسی و نصب Node Exporter با Ansiblecd ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"

# روی WSL/Windows کلید را برای رعایت پرمیشن 600 به /tmp کپی کنید:
cp target-node/id_ed25519 /tmp/sandbox_ed25519 && chmod 600 /tmp/sandbox_ed25519

ansible all -m ping --private-key /tmp/sandbox_ed25519
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519

# اجرای دوم برای اثبات Idempotence (changed=0, failed=0):
ansible-playbook site.yml --private-key /tmp/sandbox_ed25519
۴. دسترسی به سرویس‌ها و داشبوردهاسرویسآدرس دسترسیاطلاعات ورود / توضیحاتAPI اپلیکیشنhttp://localhost/health و http://localhost/api/itemsاندپوینت سلامت و CRUD آیتم‌هاGrafanahttp://localhost:3000admin / admin ← پوشه Sandbox ObservabilityPrometheushttp://localhost:9090/targets و http://localhost:9090/alertsوضعیت ۷ تارگت و قوانین هشدارAlertmanagerhttp://localhost:9093مدیریت و وضعیت هشدارهای فعالcAdvisorhttp://localhost:8081مصرف لحظه‌ای منابع کانتینرها📊 پیش‌نمایش داشبوردها، هشداردهی و CI/CD۱. وضعیت تارگت‌های Prometheus (هر ۷ تارگت UP)۲. داشبوردهای تخصصی Grafana (Provisioning as Code)ترافیک و اپلیکیشن (Golden Signals)سلامت دیتابیس‌ها (MariaDB & Redis)زیرساخت، کانتینرها و لاگ جامع۳. هشداردهی زنده تلگرام (Firing / Resolved) و پایپ‌لاین سبز GitHub Actionsهشدار قطعی و بازیابی Redis در تلگرامپایپ‌لاین ۴ مرحله‌ای GitHub Actions🧪 فضای توسعه‌پذیر برای تمرین‌های SRE و Chaos (scenarios/)پوشه scenarios/ به صورت هدفمند در ساختار مخزن پیش‌بینی شده تا به عنوان آزمایشگاه تزریق خطا (Failure Injection) روی همین بستر یکپارچه عمل کند؛ از جمله سناریوهای آینده مانند:تزریق فشار حافظه و مشاهده هشدار ContainerHighMemory پیش از OOMKilledشبیه‌سازی اختلال سرویس systemd یا پر شدن دیسک روی target-nodeتست بازیابی بکاپ فشرده MariaDB از ولوم db_backupsایجاد خطاهای 5xx و تحلیل همزمان متریک Latency در Prometheus و لاگ JSON در Loki🛠️ تصمیمات مهندسی و عیب‌یابی (Engineering Decisions & Troubleshooting)اجرای سرور لینوکسی واقعی روی WSL بدون ماشین مجازی سنگین (Model A):
به جای VMهای ۲ تا ۴ گیگابایتی، از کانتینر مبتنی بر geerlingguy/docker-ubuntu2204-ansible با systemd و SSH واقعی روی پورت 22022 استفاده شد تا هم مصرف رم زیر ۲۰۰ مگابایت بماند و هم با بازه پورت‌های رزروشده Hyper-V در ویندوز تداخل ایجاد نشود.بهینه‌سازی MariaDB برای سیستم‌های ۸ گیگابایت رم:
مقادیر --innodb-buffer-pool-size=64M و --max-connections=50 تنظیم شد تا مصرف رم MariaDB حدود ۸۵ مگابایت باقی بماند و کل ۱۵ کانتینر در حالت عادی زیر ۱ گیگابایت رم مصرف کنند.رفع محدودیت world-writable و پرمیشن کلید SSH در WSL:
فایل‌سیستم مانت‌شده ویندوز در WSL (/mnt/...) پرمیشن 0777 دارد؛ به همین دلیل ansible.cfg با متغیر ANSIBLE_CONFIG صراحتاً معرفی و کلید خصوصی با chmod 600 در /tmp استفاده شد. همچنین مسیر کلید به جای hosts.ini (که اولویت بالاتری دارد) در ansible.cfg قرار گرفت تا فلگ --private-key قابل جایگزینی باشد.تزریق امن متغیرهای تلگرام در Alertmanager:
از آنجایی که Alertmanager به صورت بومی از متغیرهای محیطی در فایل YAML پشتیبانی نمی‌کند، از الگوی entrypoint با sed برای جایگزینی TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID هنگام اجرا استفاده شد تا هیچ توکنی وارد تاریخچه گیت نشود.
