// ---------- شبکه‌های پیش‌فرض: همه‌ی بازی‌های فوتبال با همین شبکه‌ها پست می‌شوند ----------
export const DEFAULT_CHANNELS = ['varzesh', 'varzishtv', 'persiana', 'irtv3', 'turkmen', 'bein1', 'bein_es'];

// ---------- لیگ‌ها (شناسه‌ها در API-Football) ----------
export const LEAGUES = [
  { key: 'PL',  id: 39,  name: 'لیگ برتر انگلیس',    enabled: true },
  { key: 'PD',  id: 140, name: 'لالیگا اسپانیا',      enabled: true },
  { key: 'SA',  id: 135, name: 'سری آ ایتالیا',       enabled: true },
  { key: 'BL1', id: 78,  name: 'بوندسلیگا آلمان',     enabled: true },
  { key: 'FL1', id: 61,  name: 'لیگ ۱ فرانسه',        enabled: true },
  { key: 'CL',  id: 2,   name: 'لیگ قهرمانان اروپا',  enabled: true },

  // مقدماتی جام جهانی: فعلاً غیرفعال (دوره‌ی مقدماتی ۲۰۲۶ تمام شده).
  // هنگام فعال‌سازی، فصل (season) را هم درست بگذارید.
  { key: 'WCQ_EU', id: 32, name: 'مقدماتی جام جهانی (اروپا)',          enabled: false },
  { key: 'WCQ_AS', id: 30, name: 'مقدماتی جام جهانی (آسیا)',           enabled: false },
  { key: 'WCQ_SA', id: 34, name: 'مقدماتی جام جهانی (آمریکای جنوبی)',  enabled: false }
];

// فصل لیگ‌های اروپایی: از ژوئیه به بعد = سال جاری، قبل از آن = سال قبل
export const seasonFor = lg => {
  if (lg.season) return lg.season;
  const d = new Date();
  return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
};

// ---------- ماژول‌ها ----------
export const FOOTBALL = { days: 8, durationMin: 130 };

// فوتسال: شبکه‌ها را بعداً اینجا بگذارید، مثلاً ['varzishtv', 'persiana']
export const FUTSAL = { durationMin: 100, channels: [] };

// رزمی: شبکه‌ها را بعداً اینجا بگذارید، مثلاً ['~bellator', '~pfl']
export const FIGHT = {
  days: 8,
  durationMin: 240,
  channels: [],
  useEspn: true,                                   // برنامه‌ی خودکار از ESPN (غیررسمی، بدون کلید)
  espnLeagues: { pfl: 'PFL', bellator: 'Bellator' }
};

// ---------- سهمیه‌ی API ----------
export const POLL = {
  dailyLimit: 100,
  spare: 3,                          // ذخیره برای اجرای دستی
  windowStartUtcMin: 10 * 60 + 30,   // ۱۵:۰۰ به وقت کابل
  windowMinutes: 12 * 60             // تا ۰۳:۰۰ به وقت کابل
};
export const fixtureRequests = () => LEAGUES.filter(l => l.enabled).length;
export const pollBudget = () => POLL.dailyLimit - fixtureRequests() - POLL.spare;

// ---------- وضعیت‌های مسابقه در API ----------
export const FINISHED = new Set(['FT', 'AET', 'PEN']);
export const CANCELLED = new Set(['PST', 'CANC', 'ABD', 'AWD', 'WO']);
export const LIVE = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP']);
