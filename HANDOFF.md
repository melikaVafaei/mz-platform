# Handoff — ادامه روی سیستم/VSCode دیگر

> هدف: کاری که روی این سیستم انجام شد، کاملِ قابلِ انتقال است. روی سیستمِ دیگر
> هرکدام از ۴ ریپو جدا clone میشود و با یک داکرِ بالا بیا، همان آزمایشگاه بالا میآید.

## ۰) چه چیز را ادامه میدهیم (خلاصهٔ ۳ خطی)
یادداشتِ دستی: یک آزمایشِ Multi-Zones فرانت داریم — یعنی «چند اپِ مستقل که پشتِ یک
دروازه دیده میشوند و یک بیسِ مشترک دارند». چطور؟
- هر اپ (محصول) یک ریپوی Next مستقل است: `app-one`, `app-two`… یک مسیرِ اختصاصی دارد.
- همه پشتِ یک دروازه (Traefik) از یک آدرس دیده میشوند.
- یک بیسِ مشترک (`shared`) فریم/منو/کلاینتِ بکاند را یکجا دارد.

توضیحِ نقشها به سیستمِ دیگر (به زبان ساده):
- `platform` = دروازه و بکاندِ دمو و «دستورِ بالا آوردنِ همه» (compose).
- `shared` = آجرهای مشترک: `@mz/core` (کلاینت + گارد ۴۰۱) و `@mz/ui-shared` (فریم/منو).
- `app-one` / `app-two` = دو محصولِ مستقل که از `shared` مصرف میکنند.

## ۱) آدرسهای گیتهاب (ریپوهای خصوصیِ خودتان)
| ریپو | آدرس |
|---|---|
| platform | `https://github.com/melikaVafaei/mz-platform` |
| shared | `https://github.com/melikaVafaei/mz-shared` |
| app-one | `https://github.com/melikaVafaei/app-one` |
| app-two | `https://github.com/melikaVafaei/app-two` |

## ۲) روی سیستمِ جدید: clone + راهاندازی
از پوشهای که میخواهی (در هر سیستم برای هر ریپو):
```bash
git clone https://github.com/melikaVafaei/mz-platform
git clone https://github.com/melikaVafaei/mz-shared
git clone https://github.com/melikaVafaei/app-one
git clone https://github.com/melikaVafaei/app-two
```
> چرا هرکدام جدا؟ چون در واقعیت هر تیم فقط ریپوی خودش را clone میکند و به بقیه
> دسترسی ندارد. (ریپو `platform` باید compose را به همسایهها گوشزد کند؛ ببین پایین.)

**مهم — چیدمانِ پوشهها** (باید دقیقاً اینجور کنار هم باشند):
```
my-workspace/
├── platform/     ← از mz-platform
├── shared/       ← از mz-shared
├── app-one/      ← از app-one
└── app-two/      ← از app-two
```
چرا؟ چون هر `next` اپ به `file:../shared/...` اشاره میکند؛ اگر هر کدام تهِ جداگانه
بدون ریشهٔ مشترک باشند، `file:..` بینظم است. همیشه همه را در یک پوشهٔ والد کنار هم نگه دار.

## ۳) بالا آوردن کل آزمایشگاه (لوکال، روی ماشینِ جدید)
```bash
cd platform
docker compose build      # تصویرهای دروازه + mock + app-one + app-two
docker compose up -d      # بالا بیاور (ابتدای کار)
# سپس در مرورگر:
#   http://localhost/app-one/   (محصول ۱ — آن را در حالت matang)
#   http://localhost/app-two/   (محصول ۲)
```
- اطمینان: ابزارهای لازم را از قبل نصب کن: Node.js + npm + Docker (الان در سیستمِ جدید شاید لازم باشد).

## ۴) تغییر در یک محصول و بالا بردنِ فقطِ آن (تمرینِ اصلی)
```bash
cd platform
docker compose build app-one
docker compose up -d app-one     # فقط app-one بازسازی؛ app-two و بقیه دست نمیخورند
# چکِ استقلال: در app-one نوارِ «نسخه ۲» و در app-two همان قبلی است
```

## ۵) توسعهٔ سریعِ یک اپ (بدون داکر)
```bash
cd app-one && npm run dev    # پورت 3101 → http://localhost:3101/app-one/
cd app-two && npm run dev    # پورت 3102 → http://localhost:3102/app-two/
```
> اگر پورت اشغال باشد: `EADDRINUSE` ممکن است یعنی فرایندِ قدیمی هنوز running است — با
> مدیریتِ کارِ ویندوز (یا `Get-NetTCPConnection -LocalPort 3101`) بکش.

## ۶) تستِ زندهٔ جریان (لاگین → داده → ۴۰۱)
```bash
# سشن بساز
curl -s -c /tmp/c.txt -X POST http://localhost/api/v1/auth/login \
  -H "Content-Type: application/json" -d '{"username":"alireza","password":"demo123"}'
# با همان کوکی:
curl -s -b /tmp/c.txt http://localhost/api/v1/notebooks    # لیست یادداشتها
curl -s -b /tmp/c.txt http://localhost/api/v1/me           # {"username":"alireza"}
```
- اگر ۴۰۱ برگشت، گاردِ مشترک خودش به لاگینِ همان اپ میبرد.

## ۷) اگر چیزی خراب شد — کجا نگاه کنیم (بهسرعت)
1. `docker compose ps` → ببین کدام ظرف Up نیست.
2. لاگِ آن ظرف: `docker compose logs app-one` (یا app-two/mock-api/traefik).
3. «EADDRINUSE» در dev → فرایندِ قبلی را بکش.
4. «Can't resolve @mz/…» در build → یعنی `shared` در context نیست؛ چیدمانِ والد را چک کن (بخش ۲).
5. «404 از دروازه» → روت/پیشوندِ ترافیک را چک کن (باید با `PathPrefix` در compose موافق باشد).

## ۸) پرامپتی که به کلادِ سیستمِ جدید بدهی
> یک پاراگراف کوتاه، به زبانِ فارسی، که با خودِ پرامتِ زیر شروع میشود:

```
من یک آزمایشگاه Multi-Zones فرانت دارم که الان توی این سیستم قرار است ادامه بدهیم.
بازنویسیِ کنارِ ما در یک پوشهٔ جدید جمع شد:
  platform (دروازه/Traefik + mock-backend + compose)
  shared (آجرهای مشترک: @mz/core + @mz/ui-shared)
  app-one و app-two (دو محصولِ مستقل Next، با basePathِ جدا)

لطفاً فقط گامبهگام، با این روشِ کاری:
 ۱) برای هر قدم اول بگویید دقیقاً چی میخواهی بکنی، کدام فایلها را لمس میکنی، و چرا.
 ۲) بعد از هر قدم، منتظرِ تأیید من بمان (نسرنگ جلو).
 ۳) برای همهٔ فایلهایی که میسازی کامنتِ کوتاهِ فارسی بگذار.
 ۴) چیزی روی گیتهاب push نکن مگر من صریحاً بگویم (اول همهچیز را لوکال نشانم بده).
 ۵) اگر خطا دیدی، اول علت را توضیح بده بعد راهحل — مثل مربی.

خودِ اوّل این قدم را:
 - کلِ اپها را روی یک آدرس بالا بیاور (توسط compose در platform) و در مرورگر به من
   نشان بده که هم app-one دیده میشود هم app-two.
 - بعد یک تغییرِ کوچکِ واضح روی app-two بگذار (مثلاً یک نوار رنگی «نسخهٔ…» در بالای صفحه)
   و فقطِ آن را بالا ببر (docker compose build app-two && up -d app-two)، تا نشان بدهی
   app-one دست نمیخورد.

همهٔ توضیحات کوتاه و ساده رد میشوند، مثل اینکه برای خودم توضیح میدهی.
```

## ۹) یادآوریِ کارهایِ بعدی (undo yet)
- [ ] تاریخچهٔ مستقل هر ریپو کامل شده (همین الان push شد) — اگر خواستی `git pull` کن.
- [ ] متمایزکردنِ ظاهریِ app-two (الان فقط نام فرق دارد)
- [ ] یک صفحهٔ واقعیِ بیشتر در app-one (برای «ادامهٔ دادن یک محصول»)
- [ ] نقشه/قراردادِ GitLab برای دواپس (مطابق SETUP-NOTES)
