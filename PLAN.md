# PLAN — راهنمای کلی آزمایشگاه mz-lab (Multi-Zones)

> این فایل خلاصه‌ی ساده‌ی کل کار است، برای هرکسی (خودِ تو، تیم، همکار جدید).
> اگر دنبال جزئیاتِ خطاها و راه‌حل‌ها هستی، [SETUP-NOTES.md](SETUP-NOTES.md) را ببین.

## ۱) هدف در یک جمله
چند «محصول» کاملاً جدا (هرکدام ریپو، بیلد و به‌روزرسانیِ خودش) از یک آدرسِ واحد
(دروازه) دیده می‌شوند؛ و تعدادی «سرویسِ مشترک» (بیس) دارند که همه محصول از آن استفاده می‌کنند.

```
مرورگر (فقط یک آدرس: http://localhost)
        │
        ▼
   [ دروازه = Traefik ]
        │
        ├── /app-one  → app-one  (محصول ۱)
        ├── /app-two  → app-two  (محصول ۲)
        └── /api/v1/* → mock-api (بکاندِ دمو: login/سشن/داده)
```

## ۲) ساختارِ ۴ پوشه (هر کدام یک «پروژه»)
| پوشه | نقش | حاوی |
|---|---|---|
| `platform` | بستر / دروازه | `docker-compose.yml` (تعریف همه‌ی سرویس‌ها)، `mock-api/` (بکاند دمو)، `SETUP-NOTES.md` |
| `shared` | **بیسِ فرانت** | `core/` (کلاینتِ بکاند + گارد ۴۰۱) و `ui-shared/` (AppFrame + UserMenu) |
| `app-one` | محصول ۱ (Next) | `basePath=/app-one`، login + صفحه‌ی اصلی، Dockerfile |
| `app-two` | محصول ۲ (Next) | مثل app-one، فقط `basePath=/app-two` |

> قانون طلایی: **کدام «بیسِ دسترس‌ندهنده» است؟** → `shared` (فریم/کلاینت) +
> `mock-api` (auth/داده). هر محصول به این‌ها تکیه می‌کند و فقط زیرِ پیشوندِ خودش کار می‌کند.

## ۳) دستورهای اصلی (با «چرا»)
```bash
# الف) کل مجموعه را بالا بیاور (دروازه + بکاند + همه‌ی اپ‌های تعریف‌شده)
cd platform
docker compose build          # کل سرویس‌های دارای build را بساز
docker compose up -d          # بالا بیاور (آینده‌دار: بدون build)
# → سپس در مرورگر:  http://localhost/app-one/   و   http://localhost/app-two/

# ب) فقط یک محصول را به‌روزرسانی کن (مثلاً app-one) — همین کلید است:
docker compose build app-one && docker compose up -d app-one
# → فقط همین ظرف Recreate می‌شود؛ app-two و بکاند دست نمی‌خورند.
#   تستِ استقلال:
#     در app-one نشانِ «نسخه ۲» است، در app-two همان قبلی است.

# ج) ببینی چه چیزی بالا است:
docker compose ps

# د) اجرای داکری برای توسعه‌ی سریعِ یک اپ (بدون از بین بردن داکرها?):
cd app-one && npm run dev     # پورت 3101 → مرورگر: http://localhost:3101/app-one/
cd app-two && npm run dev     # پورت 3102 → مرورگر: http://localhost:3102/app-two/
```

## ۴) تستِ زنده‌ی جریان (نشان‌دادن اینکه واقعاً کار می‌کند)
```bash
# کوکی بگیر (سشن بساز)
curl -s -c /tmp/c2.txt -X POST http://localhost/api/v1/auth/login \
  -H "Content-Type: application/json" -d '{"username":"alireza","password":"demo123"}'
# با همان کوکی
curl -s -b /tmp/c2.txt http://localhost/api/v1/notebooks     # → لیست یادداشت‌ها
curl -s -b /tmp/c2.txt http://localhost/api/v1/me            # → {"username":"alireza"}

# در مرورگر:
#   http://localhost/app-one/   (بعد از ورود) → لیست + نوارِ «نسخه ۲»
#   http://localhost/app-two/   (بعد از ورود) → لیست همان
#   http://localhost:8080       → داشبوردِ ترافیک (فقط localhost)
```

## ۵) «چطور فقط یک بخش عوض شود و بقیه دست نخورند»
1. کدِ یک اپ را تغییر بده (مثلاً در `app-one`).
2. `cd platform && docker compose build app-one && docker compose up -d app-one`
3. همین. **دیگر سرویس‌ها رفرش نمی‌شوند** — چون هنوز تعریفِ compose همان است.
4. تثبیتِ نتیجه: مرورگر `app-one` نسخه‌ی جدید را دارد؛ `app-two` همان قبلی است.

> این همان چیزی است که در پروداکشن هم اتفاق می‌افتد: هر محصول را دواپس جدا می‌سازد و
> جدا دیپلوی می‌کند. (قراردادها در SETUP-NOTES: «جایگزین‌پذیر».)
