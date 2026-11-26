import { readJson, safeId } from '../lib.mjs';
import { FIGHT } from '../config.mjs';

const compact = d => d.toISOString().slice(0, 10).replace(/-/g, '');

async function espn() {
  const from = new Date();
  const to = new Date(Date.now() + FIGHT.days * 86400000);
  const out = [];
  for (const [league, label] of Object.entries(FIGHT.espnLeagues)) {
    try {
      const url = `https://site.api.espn.com/apis/site/v2/sports/mma/${league}/scoreboard?dates=${compact(from)}-${compact(to)}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      for (const e of j.events || []) {
        out.push({
          id: safeId(`fight_espn_${league}_${e.id}`),
          type: 'fight',
          league,                                   // برای قانون‌های schedule-rules (مثلاً ufc)
          comp: label,
          title: e.name || e.shortName,
          kickoff: e.date,
          durationMin: FIGHT.durationMin,
          channels: FIGHT.channels
        });
      }
    } catch (e) {
      console.log('espn', league, 'failed:', e.message);
    }
  }
  return out;
}

export default async function run() {
  const manual = readJson('data/fight.json', [])
    .filter(m => m && m.id && m.title && m.kickoff)
    .map(m => ({
      id: 'fight_' + safeId(m.id),
      type: 'fight',
      league: m.league,
      comp: m.comp || '',
      title: m.title,
      kickoff: m.kickoff,
      durationMin: Number(m.durationMin) || FIGHT.durationMin,
      channels: Array.isArray(m.channels) && m.channels.length ? m.channels : FIGHT.channels
    }));
  const auto = FIGHT.useEspn ? await espn() : [];
  return [...auto, ...manual];
}
