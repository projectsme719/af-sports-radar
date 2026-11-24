import { readJson, safeId } from '../lib.mjs';
import { FIGHT, TIMEZONE, GEMINI } from '../config.mjs';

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
          id: safeId(`fight_espn_${league}_${e.id}`), type: 'fight',
          comp: label, title: e.name || e.shortName, kickoff: e.date,
          durationMin: FIGHT.durationMin, channels: FIGHT.channels
        });
      }
    } catch (e) { console.log('espn', league, 'failed:', e.message); }
  }
  return out;
}

async function generateCaption(event, kabulTime) {
  if (!GEMINI.enabled || !process.env.GEMINI_API_KEY) return null;
  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: GEMINI.models[0] });
    const prompt = `یک پست کوتاه و هیجان‌انگیز برای تلگرام به فارسی برای این رویداد رزمی بنویس.
    - رویداد: ${event.title}
    - سازمان: ${event.comp}
    - زمان: ${kabulTime} (کابل)
    فقط متن کپشن را برگردان.`;
    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (e) { return null; }
}

export default async function run() {
  const manual = readJson('data/fight.json', [])
    .filter(m => m && m.id && m.title && m.kickoff)
    .map(m => ({
      id: 'fight_' + safeId(m.id), type: 'fight', comp: m.comp || '',
      title: m.title, kickoff: m.kickoff,
      durationMin: Number(m.durationMin) || FIGHT.durationMin,
      channels: Array.isArray(m.channels) && m.channels.length ? m.channels : FIGHT.channels
    }));

  const auto = FIGHT.useEspn ? await espn() : [];
  const allEvents = [...auto, ...manual];

  for (const e of allEvents) {
    const kabulTime = new Date(e.kickoff).toLocaleString('fa-IR', { 
      timeZone: TIMEZONE, weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' 
    });
    const hoursUntil = (new Date(e.kickoff) - new Date()) / 3600000;
    if (hoursUntil > 0 && hoursUntil <= 24) {
      const cap = await generateCaption(e, kabulTime);
      if (cap) e.caption = cap;
    }
  }
  return allEvents;
}
