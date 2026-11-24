// تنظیمات منطقه زمانی به وقت کابل افغانستان
export const TIMEZONE = "Asia/Kabul";

// لیگ‌های فوتبال (لیگ‌های قبلی حفظ شده + لیگ‌های جدید)
export const LEAGUES = [
  { id: "eng.1", name: "Premier League", faName: "لیگ برتر انگلیس", url: "https://www.premierleague.com" },
  { id: "esp.1", name: "La Liga", faName: "لالیگا اسپانیا", url: "https://www.laliga.com" },
  { id: "ita.1", name: "Serie A", faName: "سری آ ایتالیا", url: "https://www.legaseriea.it" },
  { id: "ger.1", name: "Bundesliga", faName: "بوندس‌لیگا آلمان", url: "https://www.bundesliga.com" },
  { id: "fra.1", name: "Ligue 1", faName: "لیگ ۱ فرانسه", url: "https://www.ligue1.com" },
  { id: "uefa.champions", name: "UEFA Champions League", faName: "لیگ قهرمانان اروپا", url: "https://www.uefa.com/uefachampionsleague" }
];

// اتصال لیگ‌ها به کانال‌های پخش‌کننده در channels.json
export const LEAGUE_CHANNELS = {
  "eng.1": ["sky_sports_football", "tnt_sports_1"],
  "esp.1": ["dazn_laliga", "paramount_plus"],
  "ita.1": ["dazn_seriea", "paramount_plus"],
  "ger.1": ["sky_deutschland", "tnt_sports_1"],
  "fra.1": ["ligue1_plus", "tnt_sports_1"],
  "uefa.champions": ["tnt_sports_1", "paramount_plus"]
};

// تنظیمات فوتسال
export const FUTSAL = {
  channels: ["fifa_plus_futsal", "irib_varzesh"]
};

// تنظیمات رزمی (UFC)
export const FIGHT = {
  channels: ["ufc_fight_pass", "tnt_sports_ufc", "paramount_ufc", "irib_varzesh"],
  espnLeagues: ["ufc"] 
};

// لینک اتوماتیک پلی‌لیست پروژه شما (برای دکمه شیشه‌ای)
export const PROJECT_PLAYLIST_URL = "https://raw.githubusercontent.com/projectsme719/iptv-stream-/main/playlist.m3u"; 
// (اگر نام فایل پلی‌لیست پروژه شما چیز دیگری است، این لینک را تغییر دهید)
