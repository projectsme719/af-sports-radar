# ربات پخش زنده‌ی ورزشی (تلگرام + GitHub Actions)

همه‌ی کارها (برنامه‌ی مسابقات، پست‌های پخش زنده، نتیجه‌ی زنده، اخبار) روی **GitHub Actions** اجرا می‌شوند.
ربات serverless فقط `/start` را جواب می‌دهد (پوشه‌ی `bot/`).

## ساختار

```
index.html                      مینی‌اپ (GitHub Pages)
manual.json                     مسابقات دستی متفرقه
data/futsal.json  fight.json    مسابقات دستی فوتسال و رزمی
data/custom-channels.json       شبکه‌های سفارشی (لینک رسمی یا استریم مجاز)
data/schedule-rules.json        قانون‌های «کدام لیگ/روز/ساعت ← کدام شبکه» (به وقت کابل)
scripts/                        کد اصلی (config.mjs همه‌ی تنظیمات)
scripts/modules/                ماژول‌های فوتبال، فوتسال، رزمی
bot/                            هندلرهای ربات (در محیط ربات بگذارید، نه GitHub)
.github/workflows/              زمان‌بندی‌ها

فایل‌های زیر خودکار ساخته می‌شوند و دستی ویرایش نمی‌شوند:
channels.json  live.json  state.json  status.json  news-state.json  data/auto-*.json  data/fixtures-status.json
```

## راه‌اندازی

1. این پوشه را در ریپوی GitHub (عمومی) بگذارید و GitHub Pages را روی شاخه‌ی main فعال کنید.
2. Settings → Secrets and variables → Actions → این Secretها:
   - `BOT_TOKEN` (توکن ربات)
   - `ADMIN_ID` (آیدی عددی شما، برای پیام خطا)
   - `GEMINI_API_KEY` (اختیاری، برای ترجمه‌ی اخبار)
3. ربات را در کانال ادمین کنید (ارسال، ویرایش و سنجاق‌کردن پیام).
4. در BotFather مینی‌اپ را با `/newapp` بسازید؛ نام کوتاه باید با `APP_SHORT_NAME` در `post.yml` یکی باشد (الان `IPtv_Streaming`).
5. در Actions به ترتیب دستی اجرا کنید: **update-channels** ← **check-api** ← **update-fixtures** ← **post-matches** ← (یک بار) **send-guide**.

## تنظیمات مهم

- `scripts/config.mjs`: لیگ‌ها، شبکه‌های پیش‌فرض، شبکه‌های ثابت ایرانی، احتمال پخش، اخبار، Gemini، متن راهنما.
- `.github/workflows/post.yml`: شناسه‌ی کانال، یوزرنیم ربات، نام مینی‌اپ.
- شبکه‌ی سفارشی: در `data/custom-channels.json` با `"kind": "link"` برای لینک رسمی، یا بدون `kind` برای استریمی که اجازه‌ی بازپخشش را دارید. سپس در `data/schedule-rules.json` به لیگ/روز/ساعت وصلش کنید.

## نکات

- ساعت‌ها در `schedule-rules.json` به وقت کابل هستند و مبنای آن‌ها بررسی‌نشده است؛ خودتان بررسی کنید.
- جدول `BROADCAST` در `config.mjs` تخمین است، نه اندازه‌گیری.
- ESPN و Google News RSS رسمی/مستند نیستند و ممکن است تغییر کنند؛ خطاها به `ADMIN_ID` می‌رسند.
- فقط جریان‌هایی را اضافه کنید که اجازه‌ی بازپخششان را دارید. لینک‌هایی که نام کاربری، رمز یا توکن حساب شخصی دارند را هرگز منتشر نکنید.
