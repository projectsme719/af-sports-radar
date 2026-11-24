import fs from 'node:fs';

export const TZ = 'Asia/Kabul';
export const KABUL_OFFSET_MS = 4.5 * 3600 * 1000;
export const TYPE_ICON = { football: '⚽', futsal: '🥅', fight: '🥊' };

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

export function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// فقط حروف مجاز برای پارامتر startapp
export function safeId(id) {
  return String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
}

// ---------- فیلتر بازی‌های داخلی ایران ----------
const IRAN_COMPETITIONS = [
  /persian gulf/i, /azadegan/i, /hazfi/i, /iran pro league/i, /iranian (football|futsal)/i,
  /لیگ برتر خلیج فارس/, /لیگ آزادگان/, /جام حذفی/, /لیگ برتر فوتسال/, /لیگ دسته/
];

const IRAN_TEAMS = [
  /persepolis/i, /esteghlal/i, /sepahan/i, /tractor/i, /foolad/i, /gol ?gohar/i,
  /zob ?ahan/i, /malavan/i, /nassaji/i, /pa?ykan/i, /aluminium arak/i, /mes rafsanjan/i,
  /mes kerman/i, /chadormalu/i, /shams azar/i, /havadar/i, /kheybar/i, /sanat naft/i,
  /naft masjed/i, /gity ?pasand/i, /mes sungun/i, /fajr sepasi/i,
  /پرسپولیس/, /استقلال/, /سپاهان/, /تراکتور/, /فولاد/, /گل ?گهر/, /ذوب ?آهن/, /ملوان/,
  /نساجی/, /پیکان/, /آلومینیوم/, /مس رفسنجان/, /مس کرمان/, /چادرملو/, /شمس ?آذر/,
  /هوادار/, /خیبر/, /صنعت نفت/, /نفت مسجد/, /گیتی ?پسند/, /مس سونگون/, /فجر سپاسی/
];

export const isIranianTeam = name => IRAN_TEAMS.some(r => r.test(name || ''));

// فقط وقتی «داخلی» حساب می‌شود که لیگ ایرانی باشد یا هر دو تیم باشگاه ایرانی باشند
export function isIranDomestic(m) {
  if (IRAN_COMPETITIONS.some(r => r.test(m.comp || ''))) return true;
  const parts = String(m.title || '').split(/\s[-–—]\s/);
  return parts.length === 2 && isIranianTeam(parts[0]) && isIranianTeam(parts[1]);
}

// ---------- کانال‌ها ----------
// استریم‌ها در categories هستند و لینک‌های رسمی (kind: 'link') در links
export function loadChannels() {
  const data = readJson('channels.json', { categories: [], links: [] });
  const map = new Map();
  for (const c of data.categories || []) {
    for (const ch of c.channels) if (ch.key && !map.has(ch.key)) map.set(ch.key, ch);
  }
  for (const ch of data.links || []) {
    if (ch.key && !map.has(ch.key)) map.set(ch.key, { ...ch, kind: 'link' });
  }
  return map;
}

// ref می‌تواند کلید کانال باشد (مثل varzesh) یا جستجو در نام با علامت ~ (مثل ~bellator)
export function resolveChannel(ref, map) {
  if (!ref) return null;
  if (ref.startsWith('~')) {
    const kw = ref.slice(1).toLowerCase();
    for (const ch of map.values()) if (ch.name.toLowerCase().includes(kw)) return ch;
    return null;
  }
  return map.get(ref) || null;
}

// ---------- قالب‌بندی زمان (به وقت کابل) ----------
const timeFmt = new Intl.DateTimeFormat('fa-AF', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const dayFmt = new Intl.DateTimeFormat('fa-AF', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
export const fmtTime = v => timeFmt.format(new Date(v));
export const fmtDay = v => dayFmt.format(new Date(v));
