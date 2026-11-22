// کلاینت ESPN (API عمومی و غیررسمی؛ بدون کلید)

async function getEvents(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) {
    let body = '';
    try { body = (await r.text()).replace(/\s+/g, ' ').slice(0, 120); } catch {}
    throw new Error(`HTTP ${r.status}${body ? ' ' + body : ''}`);
  }
  const j = await r.json();
  return j.events || [];
}

const toDate = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
const toStr = d => d.toISOString().slice(0, 10).replace(/-/g, '');

// dates: «YYYYMMDD» یا بازه‌ی «YYYYMMDD-YYYYMMDD»
export async function espnScoreboard(sport, league, dates) {
  const base = `https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/scoreboard`;

  // تلاش اول: بازه‌ی تاریخ، بدون پارامتر اضافه
  try {
    return await getEvents(`${base}?dates=${dates}`);
  } catch (e) {
    if (!dates.includes('-')) throw new Error(`ESPN ${league}: ${e.message}`);
    console.log(`ESPN ${league}: range failed (${e.message}), trying day by day`);
  }

  // تلاش دوم: روز به روز
  const [a, b] = dates.split('-');
  const byId = new Map();
  let ok = false;
  let lastErr = '';
  const end = toDate(b);
  for (let d = toDate(a), i = 0; d <= end && i < 12; d = new Date(d.getTime() + 86400000), i++) {
    try {
      for (const e of await getEvents(`${base}?dates=${toStr(d)}`)) byId.set(String(e.id), e);
      ok = true;
    } catch (err) {
      lastErr = err.message;
    }
  }
  if (!ok) throw new Error(`ESPN ${league}: ${lastErr}`);
  return [...byId.values()];
}

// استخراج فیلدهای لازم از یک رویداد
export function parseEvent(e) {
  const comp = e.competitions && e.competitions[0];
  const list = (comp && comp.competitors) || [];
  const home = list.find(c => c.homeAway === 'home');
  const away = list.find(c => c.homeAway === 'away');
  const name = c => c && c.team && (c.team.shortDisplayName || c.team.displayName);
  const st = e.status || {};
  const type = st.type || {};
  return {
    id: String(e.id),
    date: e.date,
    homeName: name(home),
    awayName: name(away),
    homeScore: home && home.score != null ? String(home.score) : null,
    awayScore: away && away.score != null ? String(away.score) : null,
    state: type.state,                 // pre | in | post
    name: type.name || '',
    clock: st.displayClock || ''
  };
}

// تبدیل وضعیت ESPN به کدهای مورد استفاده در post.mjs
export function normalizeStatus(p) {
  const n = String(p.name || '').toUpperCase();
  if (/POSTPONED/.test(n)) return 'PST';
  if (/CANCEL/.test(n)) return 'CANC';
  if (/ABANDON/.test(n)) return 'ABD';
  if (/SUSPEND|DELAY/.test(n)) return 'SUSP';
  if (p.state === 'post') return 'FT';
  if (p.state === 'in') {
    if (/HALFTIME/.test(n)) return 'HT';
    if (/EXTRA|OVERTIME/.test(n)) return 'ET';
    return '2H';
  }
  return 'NS';
}
