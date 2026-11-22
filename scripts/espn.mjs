// کلاینت ESPN (API عمومی و غیررسمی؛ بدون کلید)
export async function espnScoreboard(sport, league, dates) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/scoreboard?dates=${dates}&limit=300`;
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`ESPN ${league}: HTTP ${r.status}`);
  const j = await r.json();
  return j.events || [];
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
