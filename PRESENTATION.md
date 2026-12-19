# mz-lab — ارائهٔ معماربندی Multi-Zones | Presentation of the Multi-Zones Architecture

> دو زبانه برای ارائه | Bilingual for the presentation
>
> این سند برای کسی است که می‌خواهد بفهمد «این چرا درست شده و چطور اجرا می‌شود». هر بخش هم فارسی هم انگلیسی دارد.
> Written so the reader knows *why* the lab exists, *how* each piece runs, and *what* each person is allowed to do.

---

## ۰) چرا این آزمایشگاه؟ چرا ارائهٔ آن؟ / Why this lab, why presenting it

**فارسی:** شرکت پروژهٔ واقعی را روی GitLab دارد. تیم‌ها مستقل‌اند: هر تیم باید فرانت/اپِ خودش را **بدون کانفلیکت** و **بدون وابستگی به دیگران** توسعه دهد و به تنهایی **پابلیش/دیپلوی** کند. ما می‌خواهیم ثابت کنیم که چند اپ Next.js جدا می‌توانند از یک آدرس واحد در پشت یک دروازه سرو شوند و در عین حال احراز هویت، منو، و قاب مشترک «یک جا» (در بیس) بماند. این «بیس» پکیج‌هایی است که همهٔ اپ‌ها نصب می‌کنند، نه کپی.

**English:** The company's real project lives on GitLab. Teams are independent: each team must develop/publish/deploy its own front-end app *without merge conflicts* and *without depending on others*. We prove that several independent Next.js apps can be served from one address behind a gateway, while auth, the menu, and the shared frame stay in ONE place (the *base*). The "base" are packages every app *installs* — never copied.

---

## ۱) نقشهٔ کلی / Big picture

**فارسی:**

```
کاربر فقط یک آدرس دارد:  http://localhost:8000
                    │
                    ▼
          [ gateway — دروازهٔ مرکزی (بدون وابستگی) ]
                    │
    ┌───────────────┼──────────────┬───────────────────────┐
    │               │              │                       │
 /login          /app-one       /app-two               /api/v1/*, /task-manager, ...
    │               │              │                       │
 auth-zone(3103) app-one(3101)  app-two(3102)     online-api(3910) → DummyJSON
```

- **gateway** — Node سرور بدون هیچ dependency؛ با `prefix` مسیر را می‌خواند و به سرویسِ درست می‌فرستد. هم HTTP هم WebSocket (برای HMR در dev).
- **auth-zone** — اپ Next.js مستقلِ تیم احراز هویت؛ صفحهٔ **لاگین مرکزی** را در ریشه سرو می‌کند (`/login`). در هیچ اپِ محصول فولدِری به اسم `login` وجود ندارد.
- **app-one / app-two** — دو محصول مستقل (Next App Router + TypeScript)، هرکدام `basePath`/`assetPrefix`/پورت/ریپوی جدا.
- **shared** — بیس: `@mz/core` (HTTP client با گارد ۴۰۱ + `createInstance` + `bus` + `login`/`logout`) و `@mz/ui-shared` (`AppFrame`, `UserMenu`, `MzLogin`, `MzProvider`, هوک‌ها).
- **online-api** — آداپتورِ بک‌اندِ ناوابسته (بدون dependency): به **API عمومی DummyJSON** وصل است، کوکیِ سشنِ HttpOnly را مدیریت می‌کند (`/v1/me`, `/v1/notebooks`, لاگین/لاگوت). هیچ داده/سرویس محلی ندارد — همه‌چیز از اینترنت واقعی می‌آید.
- **mock-services (حذف شد)** — در این مسیر (`feat/online-backend`) شبیه‌ساز مایکروسرویس‌های محلی حذف شد؛ سرویس‌ها همان‌قرارداد قبلی را از DummyJSON می‌گیرند (`/task-manager` → todos، `/messenger` → comments، `/billing` → carts، `/object-manager` → products).

**English:**

```
(User has one address)  http://localhost:8000
                    │
                    ▼
          [ gateway — zero-dependency central proxy ]
                    │
    ┌───────────────┼──────────────┬───────────────────────┐
    │               │              │                       │
 /login          /app-one       /app-two               /api/v1/*, /task-manager, ...
    │               │              │                       │
 auth-zone(3103) app-one(3101)  app-two(3102)     online-api(3910) → DummyJSON
```

- **gateway** — a Node server with no dependencies; matches the path by `prefix` and forwards to the right app/service. Handles both HTTP and WebSocket (for HMR in dev).
- **auth-zone** — an independent Next.js app (the "auth team"); serves the **central login page** at its root (`/login`). No product app has a `login` folder.
- **app-one / app-two** — two independent products (Next App Router + TypeScript), each with its own `basePath`/`assetPrefix`/port/repo.
- **shared** — the base: `@mz/core` (HTTP client with central 401 guard + `createInstance` + `bus` + `login`/`logout`) and `@mz/ui-shared` (`AppFrame`, `UserMenu`, `MzLogin`, `MzProvider`, hooks).
- **online-api** — a zero-dependency backend adapter (`online-api`): talks to the **public DummyJSON API**, manages the HttpOnly session cookie (`/v1/me`, `/v1/notebooks`, login/logout). No local data/services — everything comes from the real internet.
- **mock-services (removed)** — on this path (`feat/online-backend`) the local microservice simulator was removed; the services get the same contract from DummyJSON (`/task-manager` → todos, `/messenger` → comments, `/billing` → carts, `/object-manager` → products).

---

## ۲) نگاشت به پروژهٔ واقعی / Mapping to the real project

**فارسی:**

| آزمایشگاه (اینجا) | پروژهٔ واقعی شرکت |
|---|---|
| `platform/gateway` | اینگرس / لودبالانسر (Traefik, nginx یا LB شرکت) |
| `platform/auth-zone` | اپ/تیمِ احراز هویت واقعی (لاگین مرکزی) |
| app-one, app-two | تیم‌های محصول جدا؛ هرکدام ریپو + CI/CD جدا |
| `shared` با `file:../shared` | پکیج‌های `@mz/*` روی رجیستری داخلی (verdaccio/npm-registry) |
| `online-api` → DummyJSON | سرویس احراز هویت + داده‌ی واقعی (auth + resources) |
| `createInstance({microAddress})` | همان `createInstance` تیم‌های شرکت (آدرس از env + پروکسی مرکزی) |
| `node mz.mjs up / deploy app-x` | CI/CD جدا برای هر اپ |
| کوکی `Path=/` + گارد ۴۰۱ → `/login?next=` | ورود واحد + بازگشت به صفحهٔ قبلی |

**English:**

| Lab (here)  | Real company project |
|---|---|
| `platform/gateway` | ingress / load balancer (Traefik, nginx or company LB) |
| `platform/auth-zone` | real auth team/app (central login) |
| app-one, app-two | separate product teams; each with its own repo + CI/CD |
| `shared` via `file:../shared` | `@mz/*` packages on the internal registry (verdaccio/npm-registry) |
| `online-api` → DummyJSON | real auth + data service (auth & resources) |
| `createInstance({microAddress})` | the very `createInstance` teams use (address from env + central proxy) |
| `node mz.mjs up / deploy app-x` | separate deploy pipeline per app |
| cookie `Path=/` + 401 guard → `/login?next=` | single sign-in + return to previous page |

---

## ۳) ست‌آپ از صفر / Setup from scratch

**فارسی — نیازمندی‌ها:** Node.js ≥ 20، npm. (این دمو تماماً локال است؛ **بدون Docker**.)

**English — Requirements:** Node ≥ 20, npm. (The whole demo runs locally; **no Docker**.)

```bash
# از ریشه‌ی mz-lab — نصب وابستگی‌های هر بسته‌ی مستقل
# نکته: platform/online-api و platform/gateway صفر وابستگی‌اند (بدون npm install)؛
# platform/ (خودِ پلتفرم) پوشه‌ی container است و package.json ندارد.
cd app-one          && npm install && cd ..
cd app-two          && npm install && cd ..
cd shared/core      && npm install && cd ../..
cd shared/ui-shared && npm install && cd ../..
cd platform/auth-zone     && npm install && cd ../..
```

**فارسی — متغیرهای محیطی (.env.local):** اپ‌های فرانت آدرسِ API را از env می‌خوانند (نه از کد):

```
# در app-one/.env.local — بگذارید (همان در app-two)
NEXT_PUBLIC_SERVICE_URL=http://localhost:8000/api/v1
SERVICE_URL=http://localhost:8000/api/v1
```

> در پروژهٔ واقعی این‌ها از CI/CD وارد می‌شوند؛ هرگز در git نمی‌مانند (`.env.local` در `.gitignore`).
>
> **NEXT_PUBLIC_*** مربوط به مرورگر است و در زمان build در باندل inline می‌شود؛ بنابراین کافی است موقع build وجود داشته باشد.
> **SERVICE_URL** که کد سمت سرور می‌خواند، در حالت dev از `.env.local` لود می‌شود؛ ولی سرورِ standalone (`.next/standalone/server.js`) فایل `.env` را خودش نمی‌خواند، پس `mz.mjs` هنگام start آن را در محیط فرایند تزریق می‌کند (پیش‌فرض `http://localhost:8000/api/v1`). در CI/CD هر دو از طریق متغیرهای پایپ‌لاین وارد می‌شوند.

**English — Env vars (.env.local):** front-end apps read the API address from env, never from code:

```
# in app-one/.env.local — same pattern in app-two
NEXT_PUBLIC_SERVICE_URL=http://localhost:8000/api/v1
SERVICE_URL=http://localhost:8000/api/v1
```

> In the real project these come from CI/CD; they never live in git (`.env.local` is in `.gitignore`).
>
> **NEXT_PUBLIC_*** (browser) is inlined into the bundle at build time — it only needs to exist during build.
> **SERVICE_URL** (server-side) is loaded from `.env.local` in dev; the standalone server (`.next/standalone/server.js`) does not read `.env` files itself, so `mz.mjs` injects it into the process env on start (default `http://localhost:8000/api/v1`). In CI/CD both come from pipeline variables.

---

## ۴) دستورات اجرا / Run commands

**فارسی — کل پروژه را یک‌جا (پیشنهاد برای دمو):**

```bash
cd platform
node mz.mjs up            # build هر سرویس Next + راه‌اندازی همه (online, gateway, auth-zone, app-one, app-two)
node mz.mjs up --no-build # اگر قبلاً build شده؛ فقط start
```

در همان ترمینال (`mz.mjs` مانند یک سوپروایزر است):

| دستور | کار |
|---|---|
| `status` | کدام services بالا/خاموش‌اند |
| `deploy app-two` | فقط app-two را دوباره build و جایگزین کن (بقیه دست‌نخورند) |
| `restart app-one` | بدون build، فقط restart |
| `quit` | همه را ببند |

**فارسی — دستور جداگانه (برای نشان دادن هر سرویس):**

```bash
# ۱) online-api (آداپتور به DummyJSON) — پورت 3910
cd platform/online-api && node server.js

# ۳) gateway (دروازه) — پورت 8000
cd platform/gateway && node gateway.js

# ۴) auth-zone (لاگین مرکزی) — پورت 3103
cd platform/auth-zone && npx next start -p 3103        # (بعدی که built شده)

# ۵) app-one — پورت 3101
cd app-one && npx next start -p 3101                    # (بعد از build)

# ۶) app-two — پورت 3102
cd app-two && npx next start -p 3102                    # (بعد از build)
```

> برای توسعه (با hot reload): `cd app-one && npm run dev` (پورت 3101)، و همین‌طور بقیه. گیتوی WebSocket را برای HMR جلو می‌برد.

**English — Everything at once (recommended for demo):**

```bash
cd platform
node mz.mjs up            # builds each Next service + starts everything (online, gateway, auth-zone, app-one, app-two)
node mz.mjs up --no-build # skip build if already built; just start
```

In the same terminal (`mz.mjs` acts as a supervisor):

| command | what it does |
|---|---|
| `status` | shows which services are up/down |
| `deploy app-two` | rebuild and swap only app-two (others untouched) |
| `restart app-one` | restart without rebuilding |
| `quit` | shut everything down |

**English — Individually (to show each service):**

```bash
# 1) online-api (DummyJSON adapter) — port 3910
cd platform/online-api && node server.js

# 3) gateway (the proxy) — port 8000
cd platform/gateway && node gateway.js

# 4) auth-zone (central login) — port 3103
cd platform/auth-zone && npx next start -p 3103        # (after it is built)

# 5) app-one — port 3101
cd app-one && npx next start -p 3101                    # (after build)

# 6) app-two — port 3102
cd app-two && npx next start -p 3102                    # (after build)
```

> For development (hot reload): `cd app-one && npm run dev` (port 3101), same for others. The gateway forwards WebSocket for HMR.

---

## ۵) دستورات بیلد و «فایل js» جادویی / Build commands and the little "js file"

### ۵.۱) Build

**فارسی:** هر اپ Next با کامند `npm run build` بیلد می‌شود (معادل `npx next build`). خروجی در `.next/` می‌آید.

```bash
cd app-one         && npm run build
cd app-two         && npm run build
cd platform/auth-zone && npm run build
```

**English:** Every Next app builds with `npm run build` (same as `npx next build`). Output goes to `.next/`.

### ۵.۲) `output: "standalone"` → `.next/standalone/server.js` چیست؟

**فارسی — این همان «فایل js» است که پرسیدید:**
- در `next.config.ts` هر اپ `output: "standalone"` گذاشته‌ایم. وقتی `npm run build` اجرا می‌شود، Next.js علاوه بر خروجی عادی، یک **server کپی/مستقل (standalone)** نیز می‌سازد:
  ```
  .next/
    standalone/
      server.js          ← ↑ این همان فایل js است
      .next/...          ← build خالصِ همین اپ
      node_modules/...   ← وابستگی‌های لازم (نه همه)
  ```
- **چرا خوب است؟** چون `server.js` همه‌چیز لازم را دارد (Node server + فایل‌های استاتیک + app code). می‌توانی آن را **بدون نصب دوبارهٔ بسته‌ها** به هر سرور/کانتینر ببری و اجرا کنی — استقرار تمام‌به‌تمام مستقل.
- **چطور اجرا می‌شود؟**

  ```bash
  cd app-one
  cd .next/standalone && PORT=3101 node server.js
  ```

  این فایل یک سرور Node خالص است: پرچم `PORT` را می‌خواند (پیش‌فرض 3000) و روی همان‌پورت سرو می‌دهد. چون این اپ `basePath=/app-one` دارد، پس وقتی پشتِ گیتوی در `http://localhost:8000/app-one` قرار می‌گیرد، درست جواب می‌دهد.

**English — this is the "js file" you asked about:**
- In every app's `next.config.ts` we set `output: "standalone"`. When `npm run build` runs, Next.js additionally produces a **self-contained server**:
  ```
  .next/
    standalone/
      server.js          ← ← this is that js file
      .next/...          ← this app's compiled output
      node_modules/...   ← only the needed deps
  ```
- **Why it matters:** `server.js` contains everything (Node server + static files + app code). You can copy it to any server/container **without reinstalling** and run it — fully independent deployment.
- **How to run it:**

  ```bash
  cd app-one
  cd .next/standalone && PORT=3101 node server.js
  ```

  It's a plain Node server: it reads the `PORT` env (default 3000) and serves on that port. Since the app has `basePath=/app-one`, it responds correctly when reached at `http://localhost:8000/app-one` behind the gateway.

**فارسی — online-api و gateway:**
آن‌ها Next نیستند؛ هر کدام صرفاً `node server.js` است (هر دو http خالصِ بدون وابستگی). هیچ build جدا ندارند؛ مستقیم اجرا می‌شوند.
**English — online-api and gateway:**
They are not Next apps; each is just `node server.js` (both dependency-free plain http). No separate build — they run directly.

---

## ۶) دیپلوی مستقل (پابلیشِ هر ریپو) / Independent deploy (publish per repo)

**فارسی — سناریوی واقعی:** تیم‌های مختلف در GitLab هرکدام ریپوی خود را دارند. تیمِ فرانتِ مشترک، `ui-shared` را با **ورژن** روی رجیستری داخلی **پابلیش** می‌کند؛ اپ‌ها با `npmrc` که به آن رجیستری وصل است، **نصب** می‌کنند — نه کپی.

در این آزمایشگاه، برای سادگی `shared` با `"file:../shared"` در `package.json` نصب می‌شود (همان‌رفتار بدون نیاز به رجیستری):

**English — Real scenario:** teams in GitLab each own their repo. The shared frontend team *publishes* `ui-shared` with a version to an internal registry; apps *install* it via an `npmrc` pointing at that registry — never copy it.

In the lab, for simplicity, `shared` is installed via `"file:../shared"` in `package.json` (same behaviour, no registry needed):

```json
// app-one/package.json
"dependencies": {
  "@mz/core": "file:../shared/core",
  "@mz/ui-shared": "file:../shared/ui-shared"
}
```

**فارسی — دیپلوی فقط یک اپ:**

```bash
# الف) با mz.mjs (تیم‌لید):
cd platform
node mz.mjs deploy app-two      # build + swap فقط app-two

# ب) دستی:
cd app-two
npm run build
npx next start -p 3102
```

**English — deploy a single app:**

```bash
# a) via mz.mjs (team lead):
cd platform
node mz.mjs deploy app-two      # build + swap only app-two

# b) manually:
cd app-two
npm run build
npx next start -p 3102
```

**فارسی — اضافه کردن اپ جدید (تیم‌لید):**
۱) پوشهٔ اپ جدید مثل app-one (basePath جدید)؛ ۲) یک خط در `platform/gateway/gateway.config.json`؛ ۳) یک خط در `platform/mz.mjs` سرویس‌ها. تیم محصول فقط `createInstance({ microAddress })` را صدا می‌زند.

**English — adding a new app (team lead):**
1) a new app folder like app-one (new `basePath`); 2) one line in `platform/gateway/gateway.config.json`; 3) one line in `platform/mz.mjs` services. The product team only calls `createInstance({ microAddress })`.

---

## ۷) سطح دسترسی هر نقش / Who accesses what

**فارسی:**

| نقش | دسترسی | مالک (مفهومی) |
|---|---|---|
| **توسعه‌دهندهٔ app-one/app-two** | فقط ریپو/پوشهٔ اپ خودش؛ کدِ auth **صفر** (لاگین/لاگوت/گارد ۴۰۱ همه در بیس/پلتفرم). نصب `@mz/core` + `@mz/ui-shared`. | تیم محصول |
| **تیم اشتراکی (shared)** | ریپوی `shared`؛ پابلیشِ نسخه‌دار روی رجیستری؛ مسئول `AppFrame`, `UserMenu`, `MzLogin`, هوک‌ها, `createInstance`, گارد ۴۰۱. | تیم فرانت‌اندِ بیس |
| **تیم احراز هویت (auth-zone)** | ریپو/پوشهٔ `platform/auth-zone`؛ صفحهٔ لاگین مرکزی. بدون دسترسی به کد اپ‌ها. | تیم auth |
| **تیم زیرساخت (platform)** | `gateway`, `online-api`, `mz.mjs`؛ مسئول اینگرس، کوکی، مسیرها، سوپروایزر. | تیم زیرساخت / تیم‌لید |
| **کاربر نهایی** | فقط `http://localhost:8000/*`؛ نمی‌داند که چند اپ پشت آن است. | — |

سطح به معنی **استقلال دیپلوی**: هر ریپو CI/CD خودش را دارد؛ یک تیم نمی‌تواند و نباید کدِ دیگری را بشکند.

**English:**

| Role | Access | (conceptual) owner |
|---|---|---|
| **app-one/app-two dev** | only its app repo/folder; **zero** auth code (login/logout/401 guard all live in the base/platform). Installs `@mz/core` + `@mz/ui-shared`. | product team |
| **Shared team** | the `shared` repo; publishes versioned packages to the registry; owns `AppFrame`, `UserMenu`, `MzLogin`, hooks, `createInstance`, 401 guard. | base frontend team |
| **Auth team (auth-zone)** | the `platform/auth-zone` repo/folder; the central login page. No access to app code. | auth team |
| **Platform/infra team** | `gateway`, `online-api`, `mz.mjs`; owns ingress, cookie, routes, supervisor. | infra / team lead |
| **End user** | only `http://localhost:8000/*`; does not know how many apps sit behind it. | — |

*Access* here means *deployment independence*: each repo has its own CI/CD; one team cannot and should not break another's code.

---

## ۸) جریان ورود / Login flow (demo walk-through)

**فارسی — در مرورگر:**

1. `http://localhost:8000/app-one` را باز کن → بدون سشن، `GET /api/v1/me` با ۴۰۱ جواب می‌دهد → گارد مرکزیِ `@mz/core` تو را به `http://localhost:8000/login?next=/app-one/` می‌فرستد.
2. فرم (`MzLogin` در auth-zone) → `POST /api/v1/auth/login` → سشن ساخته و کوکی `sessionId` (HttpOnly, SameSite=Lax, `Path=/`) ست می‌شود → بعداً به `next` (یا خانه) برمی‌گردی.
3. حالا `app-one` و `app-two` نام کاربر را از `/v1/me` (هوک `useSession` → react-query) نشان می‌دهند. روی «خروج» → `logout()` → `POST /v1/auth/logout` + پاک‌کردن کوکی → به `/login` (با `next`).
4. (اختیاری تست ۴۰۱) کوکی `sessionId` را در DevTools پاک کن (online-api هیچ endpoint باطل‌سازی ندارد) → درخواست بعدی ۴۰۱ و گاردِ مرکزی تو را دوباره به لاگین می‌فرستد.

**English — in the browser:**

1. Open `http://localhost:8000/app-one` → no session, `GET /api/v1/me` returns 401 → the central `@mz/core` guard redirects you to `http://localhost:8000/login?next=/app-one/`.
2. The form (`MzLogin` in auth-zone) → `POST /api/v1/auth/login` → creates a session and sets the `sessionId` cookie (HttpOnly, SameSite=Lax, `Path=/`) → redirects to `next` (or home).
3. Now `app-one` and `app-two` show the username from `/v1/me` (hook `useSession` → react-query). Click **«خروج / Logout»** → `logout()` → `POST /v1/auth/logout` + clears the cookie → back to `/login` (with `next`).
4. (Optional 401 test) clear the `sessionId` cookie in DevTools (online-api has no revoke endpoint) → the next request returns 401 and the central guard sends you to login again.

---

## ۹) چک‌لیست ارائه / Presentation checklist

**فارسی:**
- [ ] نشان بده که لاگین از `http://localhost:8000/login` است و در `app-one`/`app-two` فولدور `login` وجود ندارد.
- [ ] تغییر یک اپ (app-two) -> `node mz.mjs deploy app-two`؛ app-one دست‌نخورده.
- [ ] `bus`: دکمهٔ «فرستادن پیام به والد» در اپ → پیام در هدر بیس.
- [ ] `createInstance`: کارت «سرویس‌ها» در app-two که مستقیم از پروکسی می‌آید.
- [ ] `status` و `quit` را نشان بده؛ بگو `up --no-build` برای دموی سریع.
- [ ] `.next/standalone/server.js` را باز کن و توضیح بده (سرفصل ۵).
- [ ] جدول سطح دسترسی (سرفصل ۷).

**English:**
- [ ] show that login is at `http://localhost:8000/login` and neither `app-one` nor `app-two` has a `login` folder.
- [ ] change one app (app-two) → `node mz.mjs deploy app-two`; app-one is untouched.
- [ ] `bus`: the "send message to parent" button in an app → message appears in the base header.
- [ ] `createInstance`: the "services" card in app-two fetched straight through the proxy.
- [ ] show `status` and `quit`; mention `up --no-build` for a fast demo.
- [ ] open `.next/standalone/server.js` and explain it (section 5).
- [ ] the access-level table (section 7).

---

## ۱۰) خلاصه: چرا این معماری خوب است / TL;DR — why this architecture works

1. **استقلال کامل تیم‌ها** — هر اپ ریپو/CI/CD/دیپلوی خودش؛ بدون کانفلیکت.
2. **یک بیس، نه کپی** — `@mz/core` + `@mz/ui-shared` نصب/ورژن می‌شوند، هرگز کپی.
3. **هیچ auth در اپ‌ها** — لاگین، کوکی، گارد ۴۰۱، لاگوت: همه در بیس/پلتفرم؛ یک سیم برای کل سایت.
4. **مقیاس‌پذیر** — اپ جدید = یک خط گیتوی + یک خط سوپروایزر؛ تیم فقط `createInstance` صدا می‌زند.
5. **حمل‌پذیر** — بدون Docker لازم؛ `mz.mjs` سوپروایزرِ قابل‌استفاده روی هر ماشین.

---

*سند برای ارائه — آخرین به‌روزرسانی: ۲۸ آذر ۱۴۰۵ (Dec 2026).*
