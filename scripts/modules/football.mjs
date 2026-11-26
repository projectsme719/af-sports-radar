import { espnScoreboard, parseEvent } from '../espn.mjs';
import { LEAGUES, FOOTBALL, DEFAULT_CHANNELS, LEAGUE_CHANNELS } from '../config.mjs';

const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

export default async function run() {
  const from = new Date();
  const to = new Date(Date.now() + FOOTBALL.days * 86400000);
  const range = `${ymd(from)}-${ymd(to)}`;
  const out = [];
  let ok = false;
  let firstError = '';

  for (const lg of LEAGUES.filter(l => l.enabled)) {
    // شبکه‌های اختصاصی لیگ اول، بعد شبکه‌های پیش‌فرض
    const channels = [...(LEAGUE_CHANNELS[lg.slug] || []), ...DEFAULT_CHANNELS];
    try {
      const events = await espnScoreboard('soccer', lg.slug, range);
      for (const e of events) {
        const p = parseEvent(e);
        if (!p.homeName || !p.awayName || !p.date) continue;
        if (p.homeName === 'TBD' || p.awayName === 'TBD') continue;   // بازی‌های حذفی نامشخص
        out.push({
          id: `es_${p.id}`,
          apiId: p.id,
          league: lg.slug,
          type: 'football',
          comp: lg.name,
          title: `${p.homeName} - ${p.awayName}`,
          kickoff: p.date,
          durationMin: FOOTBALL.durationMin,
          channels
        });
      }
      ok = true;
      console.log('league', lg.slug, events.length, 'events');
    } catch (e) {
      console.log('league', lg.slug, 'failed:', e.message);
      if (!firstError) firstError = e.message;
    }
  }

  if (!ok) throw new Error(firstError || 'no data');   // فایل قبلی حفظ می‌شود
  return out;
}
