import { readJson, writeJson } from './lib.mjs';
import { espnScoreboard, parseEvent, normalizeStatus } from './espn.mjs';
import { FINISHED, CANCELLED } from './config.mjs';

const now = Date.now();
const ymd = ms => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

const status = readJson('status.json', {});
status.matches ||= {};

// فقط بازی‌هایی که الان نزدیک زمانشان هستند
const active = readJson('data/auto-football.json', [])
  .filter(m => m.apiId && m.league)
  .filter(m => {
    const st = status.matches[m.apiId];
    if (st && (FINISHED.has(st.short) || CANCELLED.has(st.short))) return false;
    const start = new Date((st && st.date) || m.kickoff).getTime();
    return now >= start - 10 * 60000 && now <= start + (m.durationMin + 60) * 60000;
  });

if (!active.length) {
  console.log('no active matches, no request');
  process.exit(0);
}

// گروه‌بندی بر اساس لیگ (برای هر لیگ فعال یک درخواست)
const byLeague = new Map();
for (const m of active) {
  if (!byLeague.has(m.league)) byLeague.set(m.league, new Set());
  byLeague.get(m.league).add(String(m.apiId));
}

const errs = [];
for (const [league, ids] of byLeague) {
  try {
    const events = await espnScoreboard('soccer', league, `${ymd(now - 86400000)}-${ymd(now + 86400000)}`);
    for (const e of events) {
      const p = parseEvent(e);
      if (!ids.has(p.id)) continue;
      status.matches[p.id] = {
        short: normalizeStatus(p),
        date: p.date,
        hs: p.homeScore,
        as: p.awayScore,
        clock: p.clock
      };
    }
    console.log('polled', league, ids.size, 'matches');
  } catch (e) {
    errs.push(e.message);
    console.log('poll failed:', league, e.message);
  }
}

status.error = errs.join('; ');
status.updated = new Date().toISOString();
writeJson('status.json', status);
