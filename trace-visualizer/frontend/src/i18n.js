export const TRANSLATIONS = {
  en: {
    appTitle: "Request Trace Visualizer",
    appSubtitle: "unified-prod-sandbox · Observer Probe & Loki Correlation",
    scenarios: {
      normal: {
        label: "Normal · Cache-Aside",
        desc: "Redis first, MariaDB on MISS"
      },
      force_db: {
        label: "Force DB",
        desc: "Bypass Redis, query MariaDB"
      },
      burst: {
        label: "Burst Test · 429",
        desc: "15 parallel reqs to trigger limit_req"
      },
      slow: {
        label: "Slow Timeout · 504",
        desc: "6.5s Flask delay vs 5s Nginx timeout"
      }
    },
    idleHint: "Pick a scenario to send a live traced probe through the stack.",
    topologyTitle: "Live Request Topology",
    topologySubtitle: "Click any node to inspect HTTP headers, latency breakdown, and SRE notes.",
    legend: {
      healthy: "HIT / Healthy",
      miss: "Cache MISS",
      fault: "Fault / Blocked"
    },
    inspector: {
      telemetryTab: "Live Telemetry",
      guideTab: "SRE Guide",
      nodeStatus: "Status",
      layerLatency: "Latency",
      metadataTitle: "Layer Telemetry & Error",
      headersTitle: "HTTP Response Headers",
      roleTitle: "Architecture Role",
      healthyTitle: "Healthy Behavior",
      failureTitle: "Failure Signals",
      noGuide: "Run a trace to populate layer telemetry."
    },
    logs: {
      title: "Loki Log Stream",
      refresh: "Refresh",
      emptyIdle: "Run a trace to pull correlated Nginx and Flask logs from Loki.",
      loading: "Querying Loki for",
      notIndexed: "No log lines indexed yet for",
      notIndexedHint: "Wait a second for Promtail and click Refresh.",
      unavailable: "Loki is unreachable. Graceful degradation is active."
    },
    blindDebug: {
      title: "Blind Debug Mode — Fault Detected",
      subtitle: "Diagnose the failing hop yourself first, then reveal terminal commands.",
      reveal: "Reveal Commands",
      hide: "Hide Commands",
      copy: "Copy",
      copied: "Copied"
    },
    errors: {
      backendUnreachable: "Unable to reach Trace Visualizer API:"
    },
    guides: {
      client: {
        role: "Observer probe initiating the HTTP request with a unique X-Trace-ID header.",
        healthy: "Opens TCP connection to Nginx on port 80 and gets HTTP 200 back.",
        failure: "ConnectError or ConnectTimeout means Nginx is stopped, port 80 is closed, or frontend-net routing is broken."
      },
      nginx: {
        role: "Reverse proxy and edge gatekeeper on frontend-net handling rate limits and upstream routing.",
        healthy: "Propagates X-Trace-ID to flask-app:5000 and attaches X-Handled-By: nginx.",
        failure: "429 means limit_req blocked the burst. 502 means Flask upstream refused the connection. 504 means Flask exceeded the 5s proxy_read_timeout."
      },
      flask: {
        role: "Application tier bridging frontend-net and isolated backend-net.",
        healthy: "Executes Cache-Aside flow against Redis and MariaDB while emitting JSON logs with trace_id.",
        failure: "500 indicates an unhandled Python exception. 503 with failed_layer pinpoints whether Redis or MariaDB failed."
      },
      redis: {
        role: "In-memory cache inside internal backend-net with a 15s TTL for /api/trace.",
        healthy: "Serves cached payloads in under 2ms on HIT without touching MariaDB.",
        failure: "Connection errors return 503 with failed_layer set to redis. Check container state and maxmemory policy."
      },
      mariadb: {
        role: "Relational database inside internal backend-net holding persistent item records.",
        healthy: "Queried only on Cache MISS or force_db mode; results are written back to Redis.",
        failure: "Connection failures return 503 with failed_layer set to mariadb. Check container health and max_connections."
      }
    }
  },
  fa: {
    appTitle: "بصری‌ساز مسیر درخواست",
    appSubtitle: "unified-prod-sandbox · Observer Probe و اتصال زنده به Loki",
    scenarios: {
      normal: {
        label: "عادی · Cache-Aside",
        desc: "اول بررسی Redis، در صورت MISS کوئری به MariaDB"
      },
      force_db: {
        label: "مستقیم به دیتابیس",
        desc: "دور زدن Redis و کوئری مستقیم به MariaDB"
      },
      burst: {
        label: "تست رگباری · 429",
        desc: "ارسال ۱۵ درخواست همزمان برای تست Rate Limit"
      },
      slow: {
        label: "تأخیر و Timeout · 504",
        desc: "تأخیر ۶.۵ ثانیه‌ای Flask بیش از تایم‌اوت ۵ ثانیه‌ای Nginx"
      }
    },
    idleHint: "یکی از سناریوها را انتخاب کن تا درخواست با X-Trace-ID اختصاصی روی استک اجرا شود.",
    topologyTitle: "نقشه زنده مسیر درخواست",
    topologySubtitle: "روی هر نود کلیک کن تا هدرهای واقعی، زمان پاسخ و نکات عیب‌یابی آن لایه باز شود.",
    legend: {
      healthy: "سالم / Cache HIT",
      miss: "Cache MISS",
      fault: "خطا / مسدودشده"
    },
    inspector: {
      telemetryTab: "تله‌متری زنده",
      guideTab: "راهنمای لایه",
      nodeStatus: "وضعیت",
      layerLatency: "زمان پاسخ",
      metadataTitle: "جزئیات لایه و متن خطا",
      headersTitle: "هدرهای پاسخ HTTP",
      roleTitle: "نقش در معماری",
      healthyTitle: "رفتار در حالت سالم",
      failureTitle: "نشانه‌های خرابی",
      noGuide: "ابتدا یک درخواست اجرا کن تا اطلاعات این لایه ثبت شود."
    },
    logs: {
      title: "جریان زنده لاگ‌های Loki",
      refresh: "به‌روزرسانی",
      emptyIdle: "پس از اجرای هر Trace، لاگ‌های مرتبط Nginx و Flask به‌صورت خودکار از Loki خوانده می‌شوند.",
      loading: "در حال جستجوی Loki برای شناسه",
      notIndexed: "هنوز لاگی ثبت نشده برای",
      notIndexedHint: "یکی دو ثانیه برای ایندکس Promtail صبر کن و دوباره روی به‌روزرسانی بزن.",
      unavailable: "ارتباط با Loki برقرار نشد؛ سرویس بدون خطا به کار خود ادامه می‌دهد."
    },
    blindDebug: {
      title: "حالت تمرین کور — خطا شناسایی شد",
      subtitle: "اول خودت حدس بزن کدام لایه دچار اختلال شده، بعد دستورات ترمینال را باز کن.",
      reveal: "نمایش دستورات",
      hide: "پنهان کردن",
      copy: "کپی",
      copied: "کپی شد"
    },
    errors: {
      backendUnreachable: "ارتباط با بک‌اند Trace Visualizer برقرار نشد:"
    },
    guides: {
      client: {
        role: "موتور Probe که درخواست HTTP را با هدر یکتای X-Trace-ID به سمت استک می‌فرستد.",
        healthy: "اتصال TCP به پورت 80 سرویس Nginx برقرار می‌شود و پاسخ HTTP 200 دریافت می‌کند.",
        failure: "خطای ConnectError یا ConnectTimeout یعنی کانتینر Nginx خاموش است، پورت 80 باز نیست یا شبکه frontend-net مشکل دارد."
      },
      nginx: {
        role: "Reverse Proxy و دروازه ورودی روی frontend-net برای مدیریت Rate Limit و ارسال ترافیک به Upstream.",
        healthy: "هدر X-Trace-ID را به flask-app:5000 پاس می‌دهد و هدر X-Handled-By: nginx را در پاسخ برمی‌گرداند.",
        failure: "کد 429 یعنی Rate Limit جلوی درخواست را گرفته است. کد 502 یعنی ارتباط با Flask قطع شده و کد 504 یعنی پاسخ Flask از ۵ ثانیه بیشتر طول کشیده است."
      },
      flask: {
        role: "لایه اپلیکیشن روی پورت 5000 که بین frontend-net و شبکه ایزوله backend-net پل می‌زند.",
        healthy: "الگوی Cache-Aside را روی Redis و MariaDB اجرا می‌کند و لاگ‌های JSON همراه با trace_id می‌نویسد.",
        failure: "کد 500 نشانه خطای داخلی در کد پایتون است. کد 503 به همراه فیلد failed_layer دقیقاً مشخص می‌کند Redis از دسترس خارج شده یا MariaDB."
      },
      redis: {
        role: "لایه کش درون‌حافظه‌ای روی پورت 6379 در شبکه داخلی backend-net با زمان انقضای ۱۵ ثانیه برای مسیر /api/trace.",
        healthy: "در حالت Cache HIT پاسخ را زیر ۲ میلی‌ثانیه برمی‌گرداند و هیچ فشاری به MariaDB وارد نمی‌شود.",
        failure: "در صورت قطعی یا خطای اتصال، کد 503 با failed_layer برابر redis برمی‌گردد. وضعیت کانتینر و محدودیت maxmemory را بررسی کن."
      },
      mariadb: {
        role: "دیتابیس رابطه‌ای روی پورت 3306 در شبکه ایزوله backend-net برای نگهداری دائمی داده‌ها.",
        healthy: "فقط در حالت Cache MISS یا Force DB کوئری می‌گیرد و نتیجه برای درخواست‌های بعدی در Redis ذخیره می‌شود.",
        failure: "در صورت قطعی یا خطای اتصال، کد 503 با failed_layer برابر mariadb برمی‌گردد. سلامت کانتینر و تعداد کانکشن‌ها را چک کن."
      }
    }
  }
};

export function getLocalizedSummary(traceData, lang) {
  if (!traceData) return "";
  if (lang !== "fa") return traceData.summary || "";

  const code = traceData.http_status;
  const cache = traceData.cache_status;
  const ms = traceData.total_latency_ms;
  const nodesMap = Object.fromEntries((traceData.nodes || []).map((n) => [n.id, n]));

  if (!code && traceData.overall_status === "error") {
    return "اتصال به Nginx روی پورت 80 برقرار نشد؛ خطای Connection Refused یا Timeout رخ داد.";
  }
  if (code === 429) {
    return "کد 429 Too Many Requests — Nginx به دلیل Rate Limit درخواست را پیش از رسیدن به Flask مسدود کرد.";
  }
  if (code === 502) {
    return "کد 502 Bad Gateway — Nginx سالم است اما سرویس Flask در Upstream پاسخ نمی‌دهد.";
  }
  if (code === 504) {
    return "کد 504 Gateway Timeout — پردازش Flask از محدودیت ۵ ثانیه‌ای Nginx بیشتر طول کشید.";
  }
  if (code === 500) {
    return "کد 500 Internal Server Error — خطای پیش‌بینی‌نشده درون کد Flask رخ داد.";
  }
  if (code === 503) {
    if (nodesMap.redis?.status === "error") {
      return "کد 503 — Flask نتوانست در شبکه backend-net به سرویس Redis متصل شود.";
    }
    return "کد 503 — Flask نتوانست در شبکه backend-net به دیتابیس MariaDB متصل شود.";
  }
  if (code === 200) {
    if (cache === "HIT") {
      return `پاسخ HTTP 200 — داده با Cache HIT مستقیم از Redis در ${ms} میلی‌ثانیه برگشت و کوئری به دیتابیس زده نشد.`;
    }
    if (cache === "MISS") {
      return `پاسخ HTTP 200 — کلید در Redis نبود؛ کوئری به MariaDB اجرا شد و نتیجه در ${ms} میلی‌ثانیه داخل کش ذخیره شد.`;
    }
    return `پاسخ HTTP 200 — کش Redis دور زده شد و کوئری مستقیم در ${ms} میلی‌ثانیه از MariaDB خوانده شد.`;
  }
  return traceData.summary || "";
}

export function getLocalizedFaultInfo(traceData, lang) {
  if (!traceData?.debug_hints?.available) return null;
  if (lang !== "fa") {
    return {
      title: traceData.debug_hints.title,
      symptom: traceData.debug_hints.symptom
    };
  }

  const code = traceData.http_status;
  const nodesMap = Object.fromEntries((traceData.nodes || []).map((n) => [n.id, n]));

  if (!code) {
    return {
      title: "عدم دسترسی به Nginx در لبه شبکه",
      symptom: "ارتباط TCP از سمت Probe به پورت 80 سرویس Nginx رد شده یا Timeout خورده است."
    };
  }
  if (code === 429) {
    return {
      title: "فعال شدن Rate Limit در Nginx",
      symptom: "ترافیک رگباری از حد مجاز limit_req عبور کرد و در لایه اول متوقف شد."
    };
  }
  if (code === 502) {
    return {
      title: "قطع ارتباط با Upstream · خطای 502",
      symptom: "Nginx درخواست را گرفته اما کانتینر Flask روی پورت 5000 در دسترس نیست."
    };
  }
  if (code === 504) {
    return {
      title: "تأخیر بیش از حد در Flask · خطای 504",
      symptom: "سرویس Flask درخواست را پذیرفته اما در بازه ۵ ثانیه‌ای Nginx پاسخی نداده است."
    };
  }
  if (code === 503 && nodesMap.redis?.status === "error") {
    return {
      title: "قطعی لایه کش Redis در backend-net",
      symptom: "Flask درخواست را پردازش کرده اما اتصال به پورت 6379 سرویس Redis ناموفق بوده است."
    };
  }
  if (code === 503) {
    return {
      title: "قطعی دیتابیس MariaDB در backend-net",
      symptom: "Flask نتوانسته کوئری را روی پورت 3306 دیتابیس MariaDB اجرا کند."
    };
  }
  return {
    title: "خطای داخلی در لایه اپلیکیشن",
    symptom: "درون سرویس Flask یک خطای غیرمنتظره رخ داده است."
  };
}