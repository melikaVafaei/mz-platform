# SETUP-NOTES — مِسترِ لِوِل mz-lab (فاز platform)

## چه ساختیم (تا حالا)
- [x] مرحله ۱: چهار ریپوی کاملاً جدا (platform, shared, app-one, app-two) با `git init -b main`.
- [x] مرحله ۲: `docker-compose.yml` (Traefik + mock-api) + mock-api + صفحه auth،
      همه با docker compose بالا آمد و با curl تست شد.
- [x] مرحله ۳ (قسمت ۱): ریپوی `shared` — دو پکیج:
      `@mz/core` (کلاینت API + گارد مرکزی ۴۰۱ + آدرس از env) و
      `@mz/ui-shared` (AppFrame با سایدبار اختیاری + UserMenu).
      با `npm workspaces` در کنار هم، بدون انتشار؛ مصرفش با یک fixture واقعیِ
      Next 15 (transpilePackages) تست شد و در HTML رندر شد.
      ⚠ پوشهی `shared/.tmp` یک پوشهی تست موقت است — خارج از git، باید دستی حذف شود:
      `Remove-Item -Recurse -Force "C:\Users\admin\Desktop\mz-lab\.tmp"`

### mock-api (فعلاً داخل platform)
- `POST /v1/auth/login` — سشن بساز و `Set-Cookie: sessionId` (HttpOnly) بده
- `GET /v1/me` — با ۴۰۱ اگر سشن نباشد
- `GET /v1/notebooks`, `POST /v1/notebooks` — CRUD ساده، در حافظه
- `GET /v1/chat/stream` — SSE: هر ۳۰۰ms رویداد؛ بافرِ ترافیک خاموش
- `POST /v1/_debug/revoke` — سشنِ فعلی را باطل کند (برای تست ۴۰۱)

## چطور اجرا می‌شود
> دو بخش: (الف) سرویس‌ها با docker compose، (ب) پکیج‌های shared با npm.

### (الف) دروازه (از ریپوی platform)
```bash
cd platform
docker compose up -d --build
# تست‌ها — دروازه روی localhost است:
curl -4 http://localhost/api/v1/me                 # → 401 (بدون سشن)
curl -4 -c /tmp/mz.jar -H 'Content-Type: application/json' \
     -d '{"username":"ali","password":"pass"}' \
     http://localhost/api/v1/auth/login            # → {"ok":true,"user":...} + کوکی
curl -4 -b /tmp/mz.jar http://localhost/api/v1/me   # → {"username":"ali"}
curl -4 -b /tmp/mz.jar http://localhost/api/v1/notebooks  # → لیست یادداشت‌ها
curl -4 -b /tmp/mz.jar http://localhost/api/v1/chat/stream # → SSE، هر ۳۰۰ms یکی
curl -4 -sN -b /tmp/mz.jar http://localhost/api/v1/_debug/revoke # → ok + سشن باطل
curl -4 -b /tmp/mz.jar http://localhost/api/v1/me   # → 401 (بعد از revoke)
```
- داشبورد ترافیک: `http://localhost:8080` (فقط روی 127.0.0.1)
- نکته: پورت mock-api مستقیم publish نشده؛ فقط از داخل شبکه `edge` از طریق ترافیک دیده می‌شود.

### (ب) پکیج‌های shared (از ریپوی shared)
```bash
cd shared
npm install                 # node_modules + لینک@mz/core و @mz/ui-shared + react به‌عنوان peer
node --input-type=module -e "import('@mz/core').then(m=>console.log('core ok:', typeof m.createServiceClient==='function'))"
```
- مفهوم: هر اپ در ریپوی خودش، ازshared با `transpilePackages` در next.config مصرف می‌کند
  (در گام ۴ و ۵ می‌بینیم). اینجا هنوز چیزی منتشر نمی‌شود.

## چه چیزی به GitHub وابسته است و در GitLab چه معادلی دارد
- همه‌چیز که اینجا داریم (compose، mock، auth) روی گیت تمیز است؛
  CI/CD و publish هرکدام بعداً روی GitHub Actions می‌شود و در GitLab با
  `.gitlab-ci.yml` تعویض می‌شود. (فایل CI در هر ریپو، همان‌طور که در نقشه آمد)

## خطاهایی که دیدیم و راه‌حل
- **ترافیک با دیمنِ Docker Desktop جدید (Engine 29) کار نمی‌کرد؛ روتِر mock هرگز ساخته نمی‌شد.**
  - علامت: همه‌ی درخواست‌ها از دروازه «404 page not found»، داشبورد فقط `api/dashboard`،
    و لاگ ترافیک:
    `Failed to retrieve information of the docker client and server host error="Error response from daemon: "` (پیام خالی) — حلقه‌ی بی‌پایان.
  - ریشه: ترافیک v3.3 پیش‌فرض به docker API **نسخه‌ی 1.24** وصل می‌شود؛ این دیمن فقط ≥1.40 را می‌پذیرد و یک `400` با بدنه‌ی نسخه‌های خالی برمی‌گرداند که ترافیک آن را به همان «پیام خالی» ترجمه می‌کند.
  - اثبات با بایت خام (مقایسه‌ی مستقیم روی socket): `GET /v1.24/version` → 400، `GET /v1.40/version` → 200.
  - راه‌حل: ارتقای ترافیک به **v3.7** که docker-client جدیدتر با مذاکره‌ی خودکار نسخه دارد.
    (فلگ `apiVersion`/`useAPIVersion` از v2 حذف شده؛ `DOCKER_API_VERSION` هم در کلاینت گو پرنج نمی‌شود.)
- **بعد از رفعِ بالا، باز `Cannot POST /api/v1/auth/login` از express گرفته می‌شد:**
  - یعنی روت‌ها به‌درستی به mock-api رسیده بودند ولی باید prefix `/api` قبل از
    mock حذف شود (mock با `/v1/...` سرویس‌دهی می‌کند).
  - راه‌حل: middleware `mz-strip` (stripprefix با prefix=/api) به routerهای mock
    اضافه شد؛ از آن‌جا گردش کامل ۴۰۱/۲۰۰/revoke و SSE یکی‌یکی درست کار می‌کند.

## پیش‌نویسِ «قراردادِ جایگزین‌پذیر» (مهم برای پروژه‌ی واقعی)

> این فلو طوری طراحی شده که هر لایه‌ی محلی/دمو با نسخه‌ی واقعیِ (GitLab + دواپس)
> عوض شود؛ **قراردادها همان می‌مانند.** این بخش همان‌ چیزی است که تیم فرانت تحویل می‌دهد.

### چه چیزی «قرادادِ ما»ست و ثابت می‌ماند
| قرارداد | مقدار | کجا |
|---|---|---|
| مسیر هر محصول (basePath) | `/app-one`, `/app-two`, … | `next.config.ts` |
| مسیر API پشت دروازه | `/api/v1/*` | دروازه (Traefik/نقشه) |
| کلاینتِ بکاند + گارد ۴۰۱ | + هدایت به `/<base>/login` | `@mz/core` |
| قاب و منو | AppFrame, UserMenu | `@mz/ui-shared` |
| آدرس‌ها فقط از env | `SERVICE_URL` + `NEXT_PUBLIC_*` | هر اپ (در compose/Dockerfile) |

### چه چیزی «عوض می‌شود» وقتی زیرساختِ واقعی آمد
| الان (لوکال/دمو) | در GitLab + دواپس |
|---|---|
| `docker compose up -d` روی ماشینِ خودمان | رانرِ GitLab تصویر را build + push به رجیستری؛ دیپلوی = خروجیِ ما |
| `core`/`ui-shared` با `file:../shared` | از `npm`/GitLab Package (رجیستریِ داخلی) می‌آیند |
| Traefikِ دمو | اینگرس/لودبالانسرِ دواپس (همان `PathPrefix`/قرارداد) |
| `mock-api` | بکاندِ واقعیِ شرکت (auth/پروکسی از آنِ تیم دیگر) |

### نکته‌ی کلیدیِ «جایگزین‌پذیری»
- چون آدرس‌ها فقط از env می‌آیند و مسیرها قراردادی‌اند، **هیچ توکن/راز/آدرسِ سخت‌کد در کد نیست**.
- خروجی `standalone` و `basePath` همان است که رانرهای GitLab هم مصرف می‌کنند → تعویضِ ترافیک با اینگرس، به کدِ اپ‌ها دست نمی‌زند.
- هر محصول مستقل می‌سازد/می‌پذیرد؛ به‌روزرسانیِ یکی به بقیه اثر ندارد (در همین ریپو تست می‌کنیم).

