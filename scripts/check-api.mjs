import { espnScoreboard, parseEvent } from './espn.mjs';
import { LEAGUES, NEWS } from './config.mjs';

const ymd = ms => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

// ۱) ESPN
for (const lg of LEAGUES.filter(l => l.enabled)) {
  try {
    const events = await espnScoreboard('soccer', lg.slug, `${ymd(Date.now())}-${ymd(Date.now() + 7 * 86400000)}`);
    console.log(`ESPN ${lg.slug}: OK, ${events.length} events`);
    for (const e of events.slice(0, 2)) {
      const p = parseEvent(e);
      console.log('   ', p.date, '|', p.homeName, '-', p.awayName, '|', p.state, p.homeScore, p.awayScore);
    }
  } catch (e) {
    console.log(`ESPN ${lg.slug}: FAILED -`, e.message);
  }
}

// ۲) Google News RSS
for (const t of NEWS.topics) {
  try {
    const { hl, gl, ceid } = t.locale;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(t.q)}&hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const xml = await r.text();
    const count = (xml.match(/<item>/g) || []).length;
    const first = (xml.match(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    console.log(`NEWS ${t.key}: HTTP ${r.status}, ${count} items. First: ${first.slice(0, 90)}`);
  } catch (e) {
    console.log(`NEWS ${t.key}: FAILED -`, e.message);
  }
}
