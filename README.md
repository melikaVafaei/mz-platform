# platform

ریپوی «زیرساخت» — home of the gateway و mock بک‌اند و zone احراز هویت.

## نقش این ریپو

- **compose / gateway**: `docker-compose.yml` با Traefik به‌عنوان gateway؛
  routing بر اساس path-prefix با label. یک شبکه‌ی Docker به نام `edge`.
- **mock-api**: بک‌اند آزمایشی (Express/Fastify) با
  - `POST /v1/auth/login` → ست کردن کوکی `sessionId`
  - `GET /v1/me`
  - `GET/POST /v1/notebooks`
  - `GET /v1/chat/stream` (SSE)
  - `POST /v1/auth/logout` یا endpoint مشابه برای باطل کردن سشن (برای تست ۴۰۱)
- **auth zone**: یک صفحه‌ی لاگین ساده داخل همین ریپو.
- **SETUP-NOTES.md**: دفترچه‌ی مرحله‌به‌مرحله (چه ساختیم / چطور اجرا / گیت‌هاب↔گیت‌لب / خطاها).

## چرا جدا؟

دیپلویِ gateway و auth نباید به هیچ اپ دیگری وابسته باشد؛
تغییر در این ریپو نباید اپ‌ها را rebuild کند و برعکس.
