import { apiGet } from '../apifootball.mjs';
import { LEAGUES, FOOTBALL, DEFAULT_CHANNELS, seasonFor } from '../config.mjs';

const iso = d => d.toISOString().slice(0, 10);

export default async function run() {
  const from = new Date();
  const to = new Date(Date.now() + FOOTBALL.days * 86400000);
  const out = [];
  let ok = false;
  let firstError = '';

  for (const lg of LEAGUES.filter(l => l.enabled)) {
    try {
      const { response } = await apiGet('fixtures', {
        league: lg.id,
        season: seasonFor(lg),
        from: iso(from),
        to: iso(to)
      });
      for (const f of response) {
        out.push({
          id: `af_${f.fixture.id}`,
          apiId: f.fixture.id,
          type: 'football',
          comp: lg.name,
          title: `${f.teams.home.name} - ${f.teams.away.name}`,
          kickoff: f.fixture.date,
          durationMin: FOOTBALL.durationMin,
          channels: DEFAULT_CHANNELS
        });
      }
      ok = true;
      console.log('league', lg.key, response.length, 'matches');
    } catch (e) {
      console.log('league', lg.key, 'failed:', e.message);
      if (!firstError) firstError = e.message;
    }
  }

  // اگر همه‌ی لیگ‌ها خطا دادند، فایل قبلی حفظ می‌شود
  if (!ok) throw new Error(firstError || 'no data');
  return out;
}
