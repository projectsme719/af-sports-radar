// ---------- شبکه‌های پیش‌فرض: همه‌ی بازی‌های فوتبال با همین شبکه‌ها پست می‌شوند ----------
export const DEFAULT_CHANNELS = ['varzesh', 'varzishtv', 'persiana', 'irtv3', 'turkmen', 'bein1', 'bein_es'];

// ---------- شبکه‌های ثابت با گزارش فارسی: همیشه در پست‌ها هستند ----------
// برای رزمی عمداً خالی است (نمی‌دانیم این شبکه‌ها رویدادهای رزمی را پخش می‌کنند یا نه).
export const ALWAYS_CHANNELS = {
  football: ['varzesh', 'irtv3'],
  futsal:   ['varzesh', 'irtv3'],
  fight:    []
};

// ---------- شبکه‌های اختصاصی هر لیگ (کلید کانال از channels.json یا ~کلمه) ----------
// اینجا فقط شبکه‌هایی بگذارید که مجاز به بازپخششان هستید.
export const LEAGUE_CHANNELS = {
  'eng.1': [],
  'esp.1': [],
  'ita.1': [],
  'ger.1': [],
  'fra.1': [],
  'uefa.champions': []
};

// ---------- لیگ‌ها (شناسه‌ی ESPN) ----------
export const LEAGUES = [
  { slug: 'eng.1',          name: 'لیگ برتر انگلیس',   enabled: true },
  { slug: 'esp.1',          name: 'لالیگا اسپانیا',     enabled: true },
  { slug: 'ita.1',          name: 'سری آ ایتالیا',      enabled: true },
  { slug: 'ger.1',          name: 'بوندسلیگا آلمان',    enabled: true },
  { slug: 'fra.1',          name: 'لیگ ۱ فرانسه',       enabled: true },
  { slug: 'uefa.champions', name: 'لیگ قهرمانان اروپا', enabled: true }
];

// ---------- احتمال تقریبی پخش هر لیگ از هر شبکه (۰ تا ۱) ----------
// ⚠️ تخمین است، نه اندازه‌گیری. با تجربه‌ی خودتان تنظیم کنید.
// شبکه‌ای که برای یک لیگ بالاترین عدد را داشته باشد و عددش ≥ RECOMMEND_MIN باشد،
// با ⭐ اول لیست می‌آید و در کپشن «شبکه‌ی پیشنهادی» اعلام می‌شود.
export const BROADCAST = {
  'eng.1':          { varzesh: 0.60, varzishtv: 0.25, persiana: 0.25 },
  'esp.1':          { varzesh: 0.55, varzishtv: 0.25, persiana: 0.25 },
  'ita.1':          { varzesh: 0.55, varzishtv: 0.25, persiana: 0.25 },
  'ger.1':          { varzesh: 0.50, varzishtv: 0.25, persiana: 0.25 },
  'fra.1':          { varzesh: 0.30, varzishtv: 0.25, persiana: 0.25 },
  'uefa.champions': { varzesh: 0.70, varzishtv: 0.25, persiana: 0.25, irtv3: 0.15 }
};
export const DEFAULT_PROB = 0.10;     // شبکه‌هایی که در جدول بالا نیستند
export const RECOMMEND_MIN = 0.50;    // حداقل احتمال برای پیشنهاد

// ---------- ماژول‌ها ----------
export const FOOTBALL = { days: 8, durationMin: 130 };

// فوتسال: شبکه‌ها را بعداً اینجا بگذارید، مثلاً ['varzishtv', 'persiana']
export const FUTSAL = { durationMin: 100, channels: [] };

// رزمی: شبکه‌ها را بعداً اینجا بگذارید، مثلاً ['~bellator', '~pfl']
export const FIGHT = {
  days: 8,
  durationMin: 240,
  channels: [],
  useEspn: true,
  espnLeagues: { ufc: 'UFC', pfl: 'PFL', bellator: 'Bellator' }
};

// ---------- اخبار از Google News RSS ----------
// fallbackImage: آدرس یک عکس ثابت (https) برای وقتی که خبر عکس ندارد؛ خالی = بدون عکس
const EN = { hl: 'en-US', gl: 'US', ceid: 'US:en' };
export const NEWS = {
  enabled: true,
  maxPerRun: 2,      // حداکثر خبر در هر اجرا (هر ۵ دقیقه)
  maxPerDay: 30,     // حداکثر خبر در روز (به وقت کابل)
  topics: [
    {
      key: 'football', icon: '⚽', title: 'فوتبال', locale: EN, fallbackImage: '',
      q: '("Premier League" OR "La Liga" OR "Serie A" OR "Bundesliga" OR "Ligue 1" OR "Champions League") when:2h'
    },
    { key: 'futsal', icon: '🥅', title: 'فوتسال', locale: EN, fallbackImage: '', q: 'futsal when:12h' },
    { key: 'fight',  icon: '🥊', title: 'رزمی',   locale: EN, fallbackImage: '', q: '(UFC OR Bellator OR PFL OR MMA OR boxing) when:3h' }
  ]
};

// ---------- ترجمه‌ی کپشن اخبار با Gemini ----------
export const GEMINI = {
  enabled: true,
  // به ترتیب امتحان می‌شوند. نام‌های معتبر را از خروجی check-api بردارید.
  models: ['gemini-2.5-flash-lite', 'gemini-2.0-flash-lite'],
  maxCallsPerDay: 60,        // سقف احتیاطی (ما معمولاً کمتر از ۳۰ مصرف می‌کنیم)
  maxChars: 220,             // حداکثر طول کپشن
  fallbackToEnglish: true    // اگر Gemini خطا داد، تیتر انگلیسی ارسال شود (false = ارسال نشود)
};

// ---------- پیام راهنمای کاربران (با scripts/guide.mjs سنجاق می‌شود) ----------
export const GUIDE = {
  text:
    '📲 راهنمای تماشای مسابقات\n\n' +
    'برای دیدن بازی‌ها فقط به پلیر VLC نیاز دارید؛ رایگان است.\n\n' +
    '1️⃣ VLC را از یکی از دکمه‌های زیر نصب کنید.\n' +
    '2️⃣ سر ساعت هر مسابقه، یک پست «🔴 پخش زنده» در کانال می‌آید.\n' +
    '3️⃣ روی دکمه‌ی یکی از شبکه‌ها بزنید و در صفحه‌ی باز شده «باز کردن در VLC» را انتخاب کنید.\n\n' +
    '⭐ همه‌ی شبکه‌ها هر بازی را پخش نمی‌کنند. اول شبکه‌ی ستاره‌دار (بیشترین احتمال پخش) را امتحان کنید؛ ' +
    'اگر بازی را نداشت، سراغ شبکه‌ی بعدی بروید.\n\n' +
    'ℹ️ شبکه‌های داخل ربات عمومی و رایگان‌اند و ممکن است همیشه فعال نباشند یا بازی را نداشته باشند.\n\n' +
    '🌍 پخش رسمی (برای کسانی که اشتراک دارند):\n' +
    '• لیگ برتر انگلیس: Sky Sports (بریتانیا)، Peacock / NBC (آمریکا)، Canal+ (فرانسه)\n' +
    '• لالیگا: DAZN (اسپانیا)، ESPN+ (آمریکا)، Premier Sports (بریتانیا)\n' +
    '• سری آ: DAZN (ایتالیا)، Paramount+ (آمریکا)\n' +
    '• بوندسلیگا: Sky Deutschland و DAZN (آلمان)، ESPN+ (آمریکا)\n' +
    '• لیگ ۱ فرانسه: Ligue 1+ ، beIN Sports (خاورمیانه)\n' +
    '• لیگ قهرمانان اروپا: TNT Sports (بریتانیا)، Paramount+ (آمریکا)، DAZN (آلمان)، Canal+ (فرانسه)\n' +
    '• UFC: Paramount+ (آمریکا)، TNT Sports (بریتانیا)\n\n' +
    '⚠️ این فهرست کلی است و ممکن است در کشور شما فرق کند.',
  buttons: [
    [{ text: '📱 VLC برای اندروید', url: 'https://play.google.com/store/apps/details?id=org.videolan.vlc' }],
    [{ text: '🍎 VLC برای آیفون', url: 'https://apps.apple.com/app/vlc-for-mobile/id650377962' }],
    [{ text: '💻 VLC برای کامپیوتر', url: 'https://www.videolan.org/vlc/' }]
  ]
};

// ---------- وضعیت‌های مسابقه (بعد از یکسان‌سازی در poll.mjs) ----------
export const FINISHED = new Set(['FT', 'AET', 'PEN']);
export const CANCELLED = new Set(['PST', 'CANC', 'ABD', 'AWD', 'WO']);
export const LIVE = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP']);
