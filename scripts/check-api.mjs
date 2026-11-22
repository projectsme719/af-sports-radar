import { espnScoreboard, parseEvent } from './espn.mjs';
import { LEAGUES, NEWS, GEMINI } from './config.mjs';
import { translateHeadlines } from './gemini.mjs';

const ymd = ms => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
const week = `${ymd(Date.now())}-${ymd(Date.now() + 7 * 86400000)}`;

// ۱) ESPN
console.log('=== ESPN ===');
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

// ۲) Google News RSS
console.log('=== Google News ===');
for (const t of NEWS.topics) {
  try {
    const { hl, gl, ceid } = t.locale;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(t.q)}&hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const xml = await r.text();
    const hasImg = /<media:content|<enclosure|<img /i.test(xml);
    console.log(`${t.key}: HTTP ${r.status}, ${(xml.match(/<item>/g) || []).length} items, image tags in feed: ${hasImg}`);
  } catch (e) {
    console.log(`${t.key}: FAILED -`, e.message);
  }
}

// ۳) Gemini
console.log('=== Gemini ===');
const gk = process.env.GEMINI_API_KEY;
if (!gk) {
  console.log('GEMINI_API_KEY is not set');
} else {
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': gk }
    });
    const j = await r.json();
    const names = (j.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace('models/', ''));
    console.log('HTTP', r.status, '| flash models:', names.filter(n => /flash/i.test(n)).join(', ') || '(none)');
    console.log('configured models:', GEMINI.models.join(', '));
  } catch (e) {
    console.log('model list FAILED -', e.message);
  }
  try {
    const out = await translateHeadlines(
      [{ topic: 'فوتبال', headline: 'Liverpool thrash 10-man Man Utd in Pochettino’s first match' }],
      GEMINI
    );
    console.log('translate OK via', out.model, '→', out.texts[0]);
  } catch (e) {
    console.log('translate FAILED -', e.message);
  }
}
