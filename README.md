# mz-lab — آزمایشگاه Multi-Zones / فرانت میکروفرانت

> گزارش نهایی (دو زبانه) — Final report (bilingual)
>
> هدفِ این آزمایشگاه: اثبات اینکه چند «اپ فرانت مستقل» (هرکدام با تیم، بیلد و دیپلویِ خودش) را میشود پشتِ یک دروازه و با یک «بیس مشترک» از یک آدرسِ واحد ارائه کرد — درست مثل ساختار real پروژهٔ شرکت.
>
> The goal of this lab: prove that several independent front-end apps (each with its own team, build and deploy) can be served from a single address behind one gateway with a shared base — mirroring the company's real multi-app structure.

---

## ۱) این چیز چیست؟ / What it is

یک «فروشگاه چندین اپ» (multi-zone) که شامل:

- **app-one** و **app-two** — دو محصول جدا (Next.js App Router + TypeScript)، هرکدام `basePath` و `assetPrefix` و پورتی جدا، و در بازتولید واقعی: یک ریپو/CI/CD جدا.
- **shared** — بیسِ مشترکِ فرانت‌اند:
  - `@mz/core` — کلاینت HTTP با گارد مرکزی ۴۰۱ + `createInstance` برای مایکروسرویس‌ها + `bus` برای ارتباط بیس↔زون.
  - `@mz/ui-shared` — `AppFrame` (هدر + سایدبارِ پیش‌فرضِ بیس)، `UserMenu`، هوک‌ها (`useSession`, `useMzEvent`), `MzProvider` (react-query).
- **platform** — زیرساخت:
  - `gateway` — دروازهٔ مرکزی بدون وابستگی (اینجا جای **Traefik** را می‌گیرد).
  - `auth-zone` — اپِ Next.js جدای تیم احراز هویت (پورت 3103)؛ صفحهٔ **لاگین مرکزی** را در ریشه سرو می‌کند (`/login`).
  - `online-api` — آداپتورِ بک‌اند (صفر وابستگی): به **API عمومی DummyJSON** وصل است، کوکیِ سشن `HttpOnly` را مدیریت می‌کند و پاسخ‌ها را به همان قرارداد اپ‌ها شکل می‌دهد (`/v1/me`, `/v1/notebooks`, سرویس‌های `createInstance`). جایگزینِ `mock-api` + `mock-services` — هیچ داده/سرویس محلی ندارد؛ همه‌چیز از اینترنت واقعی می‌آید.
  - `mz.mjs` — «یک ترمینال برای کل پروژه» (build، up، deploy فقط یک اپ، status، quit).

> In real deployment this maps to: generic ingress (Traefik/nginx or the company's LB) → each app deployed independently → shared packages published to an internal registry → real backend (here: online-api proxies the public DummyJSON instead of a local mock).

---

## ۲) معماری / Architecture

```
کاربر فقط یک آدرس دارد:  http://localhost:8000
                    │
                    ▼
          [ gateway (پروکسی مرکزی) ]
                    │
    ┌───────────────┼──────────────┬───────────────────────┐
    │               │              │                       │
 /login          /app-one       /app-two               /api/v1/* , /task-manager , ...
    │               │              │                       │
 auth-zone(3103) app-one(3101)  app-two(3102)          online-api(3910)
                                                          │  → DummyJSON (اینترنت)
```

- احراز هویت **یک‌جا در بیس/پلتفرم** است و در **هیچ اپ‌ای وجود ندارد**: لاگین در `/login` (توسط `auth-zone` در پلتفرم سرو می‌شود؛ گیتوی آن را در ریشه هاست می‌کند)، کوکی `Path=/` → یک بار ورود، همهٔ زون‌ها.
- گارد مرکزی: هر ۴۰۱ → به `/login?next=<مسیر فعلی>`؛ بعد از ورود به همان مسیر برمی‌گردی.
- برقراری ارتباط بیس↔زون: چون هر زون بیس را در bundle خودش دارد و «حافظهٔ مشترک زنده» نیست، `bus` از sessionStorage + BroadcastChannel استفاده می‌کند (ذخیره و بازخوانی) و `useMzEvent` در هر دو سمت شنونده/فرستنده می‌نشیند.
- ناوبری بین زون‌ها با `<a href>` عادی (نه `next/link`)؛ به‌روزرسانی یکی، دیگری را rebuild نمی‌کند.

**Mental model (تیم‌لید):** پروژهٔ جدید = یک خط در `platform/gateway/gateway.config.json` + یک خط در `platform/mz.mjs`. تیمِ محصول فقط `createInstance({ microAddress: '/name' })` می‌زند؛ لاگین و پروکسی مرکزی در بیس/پلتفرم می‌ماند.

---

## ۳) اجرای کامل / Run everything

پیش‌نیاز: Node.js ≥ 20 (بدون Docker؛ همه‌چیز local است).

```bash
# بار اول (نصبِ وابستگی‌ها) — از ریشه‌ی mz-lab
# نکته: platform/online-api صفر وابستگی است (بدون npm install)؛
# platform/ (خودش) پوشه‌ی container است و package.json ندارد.
cd app-one && npm install && cd ..
cd app-two && npm install && cd ..
cd shared/core && npm install && cd ../..
cd shared/ui-shared && npm install && cd ../..
cd platform/auth-zone && npm install && cd ../..

# بالا آوردنِ کل پروژه (build + startِ همه)
cd platform
node mz.mjs up

# اگر فقط startِ دوباره می‌خواهی (با build قبلی):
node mz.mjs up --no-build
```

پس از بالا آمدن در همان ترمینال:

| دستور | کار |
|---|---|
| `status` | کدام سرویس‌ها بالا/خاموش‌اند |
| `deploy app-two` | فقط app-two را rebuild و جایگزین کن (بقیه دست‌نخورند) |
| `restart app-one` | بدون build، فقط restart |
| `quit` | همه را ببند |

آدرس‌ها:

- دروازه (پلتفرم): `http://localhost:8000`
- app-one: `http://localhost:8000/app-one`
- app-two: `http://localhost:8000/app-two`
- لاگین (مرکزی): `http://localhost:8000/login`
- API: `http://localhost:8000/api/v1/*`
- مایکروسرویس‌ها: `http://localhost:8000/task-manager`, `/messenger`, `/billing`, `/object-manager`

---

## ۴) دیپلوی فقط یک اپ / Deploy a single app

سناریوی واقعی: پروژهٔ دو تغییر کرده، فقط خودش باید بیلد/پابلیش شود.

```bash
cd platform
node mz.mjs deploy app-two     # build + replace فقط app-two
```

یا مستقل (اگر به mz.mjs نیاز نیست):

```bash
cd app-two
npm run build
node .next/standalone/server.js    # PORT=3102 HOSTNAME=0.0.0.0 (یا از mz.mjs)
```

> نکته: نسخهٔ قبلی app-two تا پایان build سرویس می‌دهد (بدون وقفه)؛ بعد swap می‌شود. سایر سرویس‌ها دست نمی‌خورند.

**تستِ استقلال:** بعد از تغییر فقط در app-two، صفحهٔ app-one همان نسخهٔ قبلی است.

---

## ۵) تستِ زنده‌ی جریان / Live flow test

```bash
# بدون سشن:
curl -i http://localhost:8000/api/v1/me                  # → 401

# سشن بساز — بک‌اندِ واقعی DummyJSON (کاربر تست‌شده: emilys / emilyspass):
curl -c /tmp/c.txt -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  --data-binary '{"username":"emilys","password":"emilyspass"}'

# با همان کوکی (داده واقعی از اینترنت):
curl -b /tmp/c.txt http://localhost:8000/api/v1/me            # → {"username":"emilys", ...}
curl -b /tmp/c.txt http://localhost:8000/api/v1/notebooks     # → یادداشت‌ها (وظایف واقعی DummyJSON)
curl -b /tmp/c.txt http://localhost:8000/task-manager         # → {service, items} از /todos
curl -b /tmp/c.txt http://localhost:8000/messenger            # → {service, items} از /comments

# Outside → باطل کردن سشن (لوگ‌اوت) → حالا ۴۰۱:
curl -b /tmp/c.txt -X POST http://localhost:8000/api/v1/auth/logout
curl -b /tmp/c.txt http://localhost:8000/api/v1/me            # → 401
```

در مرورگر: وارد `http://localhost:8000/login` شو → بعد `http://localhost:8000/app-one` و `/app-two`. نامِ کاربر (ملیکا) در هدرِ هر دو از API می‌آید (هوک `useSession` → react-query). دکمهٔ «فرستادن پیام به والد» را بزن تا پیام در هدرِ بیس ظاهر شود (بچه→والد).

---

## ۶) اضافه‌کردن app-three / Adding a third app

1. اپ جدید: clone app-one به `app-three`، فایل `next.config.ts` را تغییر بده → `basePath: "/app-three"` و `assetPrefix: "/app-three"`، اسم brand در `layout.tsx`.
2. گیتوی: در `platform/gateway/gateway.config.json`:
   ```json
   { "prefix": "/app-three", "target": "http://127.0.0.1:3103" }
   ```
3. سوپروایزر: در `platform/mz.mjs` خدمت:
   ```js
   "app-three": { cwd: "app-three", build: "npm run build", start: "npx next start -p 3103" }
   ```
4. (در پروژهٔ واقعی) سرویس جدیدش را با `createInstance({ microAddress: "/name" })` تعریف می‌کند؛ تیم فقط همین را می‌دهد.

تیمِ محصول هیچ‌چیز از زیرساخت نمی‌داند؛ فقط `@mz/core` و `@mz/ui-shared` را مصرف می‌کند.

---

## ۷) ساختار فایل‌ها / Layout

```
mz-lab/
├── README.md                  ← همین گزارش
├── platform/                  ← زیرساخت: gateway + auth + mock + سوپروایزر
│   ├── mz.mjs                 ← یک ترمینال برای کل پروژه
│   ├── gateway/gateway.js + gateway.config.json
│   ├── auth-zone/             ← اپ Next.js جدای تیم auth؛ /login را می‌سازد
│   │   └── app/page.tsx       ← <MzLogin> (لاگین مرکزی، از ui-shared)
│   └── online-api/server.js   ← آداپتور به DummyJSON (کوکی سشن + مپ پاسخ‌ها)
├── shared/
│   ├── core/                  ← @mz/core: کلاینت + ۴۰۱ + createInstance + bus + login/logout
│   └── ui-shared/             ← @mz/ui-shared: AppFrame/UserMenu/MzLogin/hooks/MzProvider
├── app-one/                   ← محصول ۱ (Next App Router + TS)  [basePath=/app-one]
│   ├── lib/client.ts          ← createServiceClient (گارد ۴۰۱ در بیس)
│   └── app/page.tsx           ← صفحهٔ اصلی (بیس را مصرف می‌کند — بدون لاگین)
└── app-two/                   ← محصول ۲ (همان ساختار)  [basePath=/app-two]
    ├── lib/client.ts          ← + createInstance: task-manager/messenger/billing
    └── app/page.tsx           ← صفحهٔ اصلی (بدون لاگین)
```

---

## ۸) چگونه پروژهٔ واقعیِ شرکت را شبیه‌سازی می‌کند / Real-project mapping

| آزمایشگاه (اینجا) | پروژهٔ واقعی شرکت |
|---|---|
| `platform/gateway` (بدون وابستگی) | اینگرس/لودبالانسر (Traefik/nginx)|
| app-one, app-two (ریپوهای مستقل) | تیم‌های محصول جدا، ریپو + CI/CD جدا |
| `platform/auth-zone` | اپ/تیم احراز هویتِ مستقل (لاگین مرکزی) |
| `shared` با `file:../shared` | پکیج‌های `@mz/*` روی رجیستری داخلی (تسبیح/verdaccio) |
| `online-api` → DummyJSON | سرویس‌های بک‌اندِ واقعی (auth + داده) — اینجا با API عمومی واقعی شبیه‌سازی شده است |
| `createInstance({microAddress})` | همان `createInstance` تیم‌های شرکت (آدرس‌ها از env + پروکسی) |
| `node mz.mjs up/deploy app-x` | pipeline دیپلوی جدا برای هر اپ |
| کوکی `Path=/` + گارد ۴۰۱ → `/login?next=` | ورود واحد + بازگشت به صفحهٔ قبلی |

**قوانین کلیدی که در کل کد رعایت شده‌اند:**
- آدرس‌ها فقط از env/تنظیمات مرکزی؛ هیچ آدرس/Host ثابتی در کدِ اپ نیست.
- اپ‌ها کدِ مشترک را **کپی نمی‌کنند**؛ فقط از `@mz/*` مصرف می‌کنند.
- هر اپ زیر پیشوندِ خودش (`/app-*` و `/api` و سرویس‌ها) با بقیه تداخل ندارد.
