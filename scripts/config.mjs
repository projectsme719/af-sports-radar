// ---------- منطقه زمانی ----------
export const TIMEZONE = "Asia/Kabul";

// ---------- لینک پلی‌لیست پروژه (برای دکمه شیشه‌ای) ----------
export const PROJECT_PLAYLIST_URL = "https://raw.githubusercontent.com/projectsme719/iptv-stream-/main/playlist.m3u";

// ---------- شبکه‌های پیش‌فرض: همه‌ی بازی‌های فوتبال با همین شبکه‌ها پست می‌شوند ----------
export const DEFAULT_CHANNELS = ['varzesh', 'varzishtv', 'persiana', 'irtv3', 'turkmen', 'bein1', 'bein_es'];

// ---------- شبکه‌های ثابت با گزارش فارسی: همیشه در پست‌ها هستند ----------
export const ALWAYS_CHANNELS = {
  football: ['varzesh', 'irtv3'],
  futsal:   ['varzesh', 'irtv3'],
  fight:    []
};

// ---------- شبکه‌های اختصاصی هر لیگ (کلید کانال از channels.json) ----------
export const LEAGUE_CHANNELS = {
  'eng.1': ['sky_sports_football', 'tnt_sports_1'],
  'esp.1': ['dazn_laliga', 'paramount_plus'],
  'ita.1': ['dazn_seriea', 'paramount_plus'],
  'ger.1': ['sky_deutschland', 'tnt_sports_1'],
  'fra.1': ['ligue1_plus', 'tnt_sports_1'],
  'uefa.champions': ['tnt_sports_1', 'paramount_plus']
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

// ---------- احتمال تقریبی پخش ----------
export const BROADCAST = {
  'eng.1':          { varzesh: 0.60, varzishtv: 0.25, persiana: 0.25 },
  'esp.1':          { varzesh: 0.55, varzishtv: 0.25, persiana: 0.25 },
  'ita.1':          { varzesh: 0.55, varzishtv: 0.25, persiana: 0.25 },
  'ger.1':          { varzesh: 0.50, varzishtv: 0.25, persiana: 0.25 },
  'fra.1':          { varzesh: 0.30, varzishtv: 0.25, persiana: 0.25 },
  'uefa.champions': { varzesh: 0.70, varzishtv: 0.25, persiana: 0.25, irtv3: 0.15 }
};
export const DEFAULT_PROB = 0.10;
export const RECOMMEND_MIN = 0.50;

// ---------- ماژول‌ها ----------
export const FOOTBALL = { days: 8, durationMin: 130 };
export const FUTSAL = { durationMin: 100, channels: [] };

export const FIGHT = {
  days: 8,
  durationMin: 240,
  channels: [],
  useEspn: true,
  espnLeagues: { pfl: 'PFL', bellator: 'Bellator' }
};

// ---------- اخبار ----------
const EN = { hl: 'en-US', gl: 'US', ceid: 'US:en' };
export const NEWS = {
  enabled: true,
  maxPerRun: 2,
  maxPerDay: 30,
  topics: [
    {
      key: 'football', icon: '⚽', title: 'فوتبال', locale: EN, fallbackImage: '',
      q: '("Premier League" OR "La Liga" OR "Serie A" OR "Bundesliga" OR "Ligue 1" OR "Champions League") when:2h'
    },
    { key: 'futsal', icon: '🥅', title: 'فوتسال', locale: EN, fallbackImage: '', q: 'futsal when:12h' },
    { key: 'fight',  icon: '🥊', title: 'رزمی',   locale: EN, fallbackImage: '', q: '(UFC OR Bellator OR PFL OR MMA OR boxing) when:3h' }
  ]
};

// ---------- ترجمه‌ی کپشن با Gemini ----------
export const GEMINI = {
  enabled: true,
  models: ['gemini-3.5-flash-lite', 'gemini-3.6-flash'],
  maxCallsPerDay: 60,
  maxChars: 250,
  fallbackToEnglish: true
};

// ---------- پیام راهنما ----------
export const GUIDE = {
  text: '📲 راهنمای تماشای مسابقات...',
  buttons: [
    [{ text: '📱 VLC برای اندروید', url: 'https://play.google.com/store/apps/details?id=org.videolan.vlc' }],
    [{ text: '🍎 VLC برای آیفون', url: 'https://apps.apple.com/app/vlc-for-mobile/id650377962' }],
    [{ text: '💻 VLC برای کامپیوتر', url: 'https://www.videolan.org/vlc/' }]
  ]
};

// ---------- وضعیت‌های مسابقه ----------
export const FINISHED = new Set(['FT', 'AET', 'PEN']);
export const CANCELLED = new Set(['PST', 'CANC', 'ABD', 'AWD', 'WO']);
export const LIVE = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP']);
