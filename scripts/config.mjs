// ---------- شبکه‌های پیش‌فرض: همه‌ی بازی‌های فوتبال با همین شبکه‌ها پست می‌شوند ----------
export const DEFAULT_CHANNELS = ['varzesh', 'varzishtv', 'persiana', 'irtv3', 'turkmen', 'bein1', 'bein_es'];

// ---------- لیگ‌ها (شناسه‌ی ESPN) ----------
export const LEAGUES = [
  { slug: 'eng.1',          name: 'لیگ برتر انگلیس',   enabled: true },
  { slug: 'esp.1',          name: 'لالیگا اسپانیا',     enabled: true },
  { slug: 'ita.1',          name: 'سری آ ایتالیا',      enabled: true },
  { slug: 'ger.1',          name: 'بوندسلیگا آلمان',    enabled: true },
  { slug: 'fra.1',          name: 'لیگ ۱ فرانسه',       enabled: true },
  { slug: 'uefa.champions', name: 'لیگ قهرمانان اروپا', enabled: true }
];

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
  espnLeagues: { pfl: 'PFL', bellator: 'Bellator' }
};

// ---------- اخبار از Google News RSS ----------
// q: عبارت جستجو (عملگر when:2h یعنی خبرهای ۲ ساعت اخیر)
// locale: زبان و کشور نسخه‌ی خبر. پیش‌فرض انگلیسی است که حتماً کار می‌کند.
const EN = { hl: 'en-US', gl: 'US', ceid: 'US:en' };
export const NEWS = {
  enabled: true,
  maxPerRun: 2,      // حداکثر خبر در هر اجرا (هر ۵ دقیقه)
  maxPerDay: 30,     // حداکثر خبر در روز (به وقت کابل)
  topics: [
    {
      key: 'football', icon: '⚽', title: 'فوتبال', locale: EN,
      q: '("Premier League" OR "La Liga" OR "Serie A" OR "Bundesliga" OR "Ligue 1" OR "Champions League") when:2h'
    },
    { key: 'futsal', icon: '🥅', title: 'فوتسال', locale: EN, q: 'futsal when:12h' },
    { key: 'fight',  icon: '🥊', title: 'رزمی',   locale: EN, q: '(UFC OR Bellator OR PFL OR MMA OR boxing) when:3h' }
  ]
};

// ---------- وضعیت‌های مسابقه (بعد از یکسان‌سازی در poll.mjs) ----------
export const FINISHED = new Set(['FT', 'AET', 'PEN']);
export const CANCELLED = new Set(['PST', 'CANC', 'ABD', 'AWD', 'WO']);
export const LIVE = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP']);
