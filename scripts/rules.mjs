import { readJson, KABUL_OFFSET_MS } from './lib.mjs';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const toMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };

// کلیدواژه‌های نام شبکه‌های خودکار (از پلی‌لیست) برای هر لیگ
export const LEAGUE_AUTO_KEYWORDS = {
  'eng.1': ['premier league'],
  'esp.1': ['laliga', 'la liga'],
  'ita.1': ['serie a'],
  'ger.1': ['bundesliga'],
  'fra.1': ['ligue 1'],
  'uefa.champions': ['champions league']
};
export const MAX_AUTO_PER_MATCH = 2;   // حداکثر شبکه‌ی خودکار برای هر بازی

export function loadRules() {
  return readJson('data/schedule-rules.json', []);
}

// آیا ساعت شروع (به وقت کابل) در این پنجره است؟
function inWindow(startMs, w) {
  const k = new Date(startMs + KABUL_OFFSET_MS);          // getUTC* = زمان کابل
  const day = DAYS[k.getUTCDay()];
  const mins = k.getUTCHours() * 60 + k.getUTCMinutes();
  if (Array.isArray(w.days) && w.days.length && !w.days.map(d => String(d).toLowerCase()).includes(day)) return false;
  const from = w.from != null ? toMin(w.from) : 0;
  const to = w.to != null ? toMin(w.to) : 24 * 60 - 1;
  return mins >= from && mins <= to;
}

// کلید شبکه‌های قانون‌های منطبق با این مسابقه
export function ruleChannels(m, startMs, rules) {
  const out = [];
  for (const r of rules) {
    if (!r || !Array.isArray(r.channels)) continue;
    if (r.league && r.league !== '*' && r.league !== m.league) continue;
    if (r.type && r.type !== m.type) continue;
    if (Array.isArray(r.when) && r.when.length && !r.when.some(w => inWindow(startMs, w))) continue;
    for (const c of r.channels) if (!out.includes(c)) out.push(c);
  }
  return out;
}

// شبکه‌های خودکار پلی‌لیست که نامشان به لیگ می‌خورد
export function autoChannels(league, channelMap) {
  const kws = LEAGUE_AUTO_KEYWORDS[league] || [];
  if (!kws.length) return [];
  const out = [];
  for (const ch of channelMap.values()) {
    if (ch.kind === 'link') continue;
    const name = ch.name.toLowerCase();
    if (kws.some(k => name.includes(k))) out.push(ch.key);
    if (out.length >= MAX_AUTO_PER_MATCH) break;
  }
  return out;
}
