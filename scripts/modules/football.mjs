import { espnScoreboard, parseEvent } from '../espn.mjs';
import { LEAGUES, FOOTBALL, DEFAULT_CHANNELS, LEAGUE_CHANNELS, TIMEZONE, GEMINI } from '../config.mjs';

const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

async function generateCaption(event, kabulTime) {
  if (!GEMINI.enabled || !process.env.GEMINI_API_KEY) return null;
  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: GEMINI.models[0] });
    const prompt = `یک پست کوتاه، هیجان‌انگیز برای تلگرام به زبان فارسی برای این بازی فوتبال بنویس.
    - لیگ: ${event.comp}
    - تیم‌ها: ${event.title}
    - زمان: ${kabulTime} (کابل)
    فقط متن کپشن را برگردان. حداکثر ۲ ایموجی.`;
    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (e) {
    console.error("Gemini error:", e.message);
    return null;
  }
}

export default async function run() {
  const from = new Date();
  const to = new Date(Date.now() + FOOTBALL.days * 86400000);
  const range = `${ymd(from)}-${ymd(to)}`;
  const out = [];
  let ok = false;
  let firstError = '';

  for (const lg of LEAGUES.filter(l => l.enabled)) {
    const channels = [...(LEAGUE_CHANNELS[lg.slug] || []), ...DEFAULT_CHANNELS];
    try {
      const events = await espnScoreboard('soccer', lg.slug, range);
      for (const e of events) {
        const p = parseEvent(e);
        if (!p.homeName || !p.awayName || !p.date) continue;
        if (p.homeName === 'TBD' || p.awayName === 'TBD') continue;

        const kabulTime = new Date(p.date).toLocaleString('fa-IR', { 
          timeZone: TIMEZONE, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' 
        });

        const eventObj = {
          id: `es_${p.id}`, apiId: p.id, league: lg.slug, type: 'football',
          comp: lg.name, title: `${p.homeName} - ${p.awayName}`, kickoff: p.date,
          durationMin: FOOTBALL.durationMin, channels
        };

        // فقط برای بازی‌های ۲۴ ساعت آینده کپشن جیمینای می‌سازیم
        const hoursUntil = (new Date(p.date) - new Date()) / 3600000;
        if (hoursUntil > 0 && hoursUntil <= 24) {
          const cap = await generateCaption(eventObj, kabulTime);
          if (cap) eventObj.caption = cap;
        }
        out.push(eventObj);
      }
      ok = true;
    } catch (e) {
      if (!firstError) firstError = e.message;
    }
  }
  if (!ok) throw new Error(firstError || 'no data');
  return out;
}
