import { readJson, writeJson } from './lib.mjs';
import { apiGet } from './apifootball.mjs';
import { POLL, pollBudget, FINISHED, CANCELLED } from './config.mjs';

const now = Date.now();
const d = new Date(now);
const today = d.toISOString().slice(0, 10);
const mins = d.getUTCHours() * 60 + d.getUTCMinutes() - POLL.windowStartUtcMin;

// فقط در پنجره‌ی پیک (۱۵:۰۰ تا ۰۳:۰۰ کابل)
if (mins < 0 || mins > POLL.windowMinutes) {
  console.log('outside peak window, no request');
  process.exit(0);
}

// سهمیه به‌صورت یکنواخت در پنجره پخش می‌شود
const budget = pollBudget();
const interval = POLL.windowMinutes / budget;
const allowed = Math.min(budget, Math.floor(mins / interval) + 1);

const quota = readJson('quota.json', {});
if (quota.day !== today) { quota.day = today; quota.polls = 0; }

const status = readJson('status.json', {});
status.matches ||= {};

if (quota.polls >= allowed) {
  console.log(`rate limit: ${quota.polls}/${allowed} polls so far, skipping`);
  process.exit(0);
}
if (status.day === today && status.remaining != null && status.remaining <= POLL.spare) {
  console.log('daily quota nearly exhausted, skipping');
  process.exit(0);
}

// فقط بازی‌هایی که الان فعال‌اند (حداکثر ۲۰ تا؛ حد خود API)
const tracked = readJson('data/auto-football.json', [])
  .filter(m => m.apiId)
  .filter(m => {
    const st = status.matches[m.apiId];
    if (st && (FINISHED.has(st.short) || CANCELLED.has(st.short))) return false;
    const start = new Date((st && st.date) || m.kickoff).getTime();
    return now >= start - 10 * 60000 && now <= start + (m.durationMin + 60) * 60000;
  })
  .slice(0, 20);

if (!tracked.length) {
  console.log('no active matches, no request spent');
  process.exit(0);
}

try {
  const { response, remaining } = await apiGet('fixtures', { ids: tracked.map(m => m.apiId).join('-') });
  for (const f of response) {
    status.matches[f.fixture.id] = {
      short: f.fixture.status.short,
      elapsed: f.fixture.status.elapsed,
      date: f.fixture.date
    };
  }
  status.remaining = remaining;
  status.error = '';
  console.log('polled', tracked.length, 'matches; remaining:', remaining);
} catch (e) {
  status.error = e.message;
  console.log('poll failed:', e.message);
}

quota.polls++;
status.day = today;
status.updated = new Date().toISOString();
writeJson('quota.json', quota);
writeJson('status.json', status);
