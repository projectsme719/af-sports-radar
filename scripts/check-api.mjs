import { apiGet } from './apifootball.mjs';
import { LEAGUES, seasonFor } from './config.mjs';

try {
  const s = await apiGet('status');
  console.log('STATUS:', JSON.stringify(s.response));
} catch (e) {
  console.log('status failed:', e.message);
}

const lg = LEAGUES[0];
try {
  const r = await apiGet('fixtures', { league: lg.id, season: seasonFor(lg), next: 3 });
  console.log(`OK: league=${lg.id} season=${seasonFor(lg)} → ${r.response.length} upcoming; remaining=${r.remaining}`);
  for (const f of r.response) console.log(f.fixture.date, '|', f.teams.home.name, '-', f.teams.away.name);
} catch (e) {
  console.log(`FAILED: league=${lg.id} season=${seasonFor(lg)} →`, e.message);
}
