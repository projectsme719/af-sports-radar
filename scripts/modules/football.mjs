import { espnScoreboard, parseEvent } from '../espn.mjs';
import { LEAGUES, FOOTBALL, DEFAULT_CHANNELS, LEAGUE_CHANNELS, TIMEZONE, GEMINI } from '../config.mjs';

const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

// تولید کپشن با استفاده از fetch (بدون نیاز به کتابخانه خارجی)
async function generateCaption(event, kabulTime) {
  if (!GEMINI.enabled || !process.env.GEMINI_API_KEY) return null;
  
  const prompt = `یک پست کوتاه، هیجان‌انگیز برای تلگرام به زبان فارسی برای این بازی فوتبال بنویس.
    - لیگ: ${event.comp}
    - تیم‌ها: ${event.title}
    - زمان شروع: ${kabulTime} (به وقت کابل)
    از ایموجی‌های مرتبط با فوتبال استفاده کن. فقط متن کپشن را برگردان. حداکثر ۲ ایموجی.`;
    
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI.models[0]}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 150 }
      })
    });
    const j = await r.json();
    return j.candidates[0].content.parts[0].text.trim();
  } catch (e) {
    console.error("Gemini error for football:", e.message);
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
        if (p.homeName === 'TBD' || p.awayName === 'TBD') continue; // بازی‌های حذفی نامشخص

        // تنظیم زمان به وقت کابل
        const kabulTime = new Date(p.date).toLocaleString('fa-IR', { 
          timeZone: TIMEZONE, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' 
        });

        const eventObj = {
          id: `es_${p.id}`, 
          apiId: p.id, 
          league: lg.slug, 
          type: 'football',
          comp: lg.name, 
          title: `${p.homeName} - ${p.awayName}`, 
          kickoff: p.date,
          durationMin: FOOTBALL.durationMin, 
          channels
        };

        // فقط برای بازی‌های ۲۴ ساعت آینده کپشن جیمینای می‌سازیم تا سهمیه هدر نرود
        const hoursUntil = (new Date(p.date) - new Date()) / 3600000;
        if (hoursUntil > 0 && hoursUntil <= 24) {
          const cap = await generateCaption(eventObj, kabulTime);
          if (cap) eventObj.caption = cap;
        }
        
        out.push(eventObj);
      }
      ok = true;
      console.log('league', lg.slug, events.length, 'events');
    } catch (e) {
      console.log('league', lg.slug, 'failed:', e.message);
      if (!firstError) firstError = e.message;
    }
  }

  if (!ok) throw new Error(firstError || 'no data');
  return out;
}
