import { espnScoreboard, parseEvent } from './espn.mjs';
import { LEAGUES, NEWS } from './config.mjs';

const ymd = ms => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
const today = ymd(Date.now());
const week = `${today}-${ymd(Date.now() + 7 * 86400000)}`;
const base = 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard';

// ۱) آزمایش چند شکل درخواست
console.log('=== ESPN request variants (eng.1) ===');
for (const q of ['', `?dates=${today}`, `?dates=${week}`, `?dates=${week}&limit=300`]) {
  try {
    const r = await fetch(base + q, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const t = await r.text();
    console.log(`${q || '(no params)'} → HTTP ${r.status}, ${t.length} bytes, ${t.slice(0, 100).replace(/\s+/g, ' ')}`);
  } catch (e) {
    console.log(`${q || '(no params)'} → FAILED ${e.message}`);
  }
}

// ۲) با کلاینت اصلی برای همه‌ی لیگ‌ها
console.log('=== ESPN via client ===');
for (const lg of LEAGUES.filter(l => l.enabled)) {
  try {
    const events = await espnScoreboard('soccer', lg.slug, week);
    console.log(`${lg.slug}: OK, ${events.length} events`);
    for (const e of events.slice(0, 2)) {
      const p = parseEvent(e);
      console.log('   ', p.date, '|', p.homeName, '-', p.awayName, '|', p.state, p.homeScore, p.awayScore);
    }
  } catch (e) {
    console.log(`${lg.slug}: FAILED -`, e.message);
  }
}

// ۳) Google News RSS
console.log('=== Google News ===');
for (const t of NEWS.topics) {
  try {
    const { hl, gl, ceid } = t.locale;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(t.q)}&hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const xml = await r.text();
    console.log(`${t.key}: HTTP ${r.status}, ${(xml.match(/<item>/g) || []).length} items`);
  } catch (e) {
    console.log(`${t.key}: FAILED -`, e.message);
  }
}
