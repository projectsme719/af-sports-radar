import { espnScoreboard, parseEvent } from '../espn.mjs';
import { LEAGUES, FOOTBALL, DEFAULT_CHANNELS, LEAGUE_CHANNELS, TIMEZONE, PROJECT_PLAYLIST_URL, GEMINI } from '../config.mjs';
import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from 'node:fs';

const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

// ۱. تابع تولید کپشن با جیمینای
async function generateCaption(event, kabulTime) {
  if (!GEMINI.enabled) {
    return `⚽ بازی ${event.title}\n🏆 لیگ: ${event.comp}\n⏰ زمان: ${kabulTime} به وقت کابل\n\nبرای تماشا از دکمه‌های زیر استفاده کنید.`;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("⚠️ GEMINI_API_KEY تنظیم نشده است.");
    return `⚽ بازی ${event.title}\n🏆 لیگ: ${event.comp}\n⏰ زمان: ${kabulTime} به وقت کابل`;
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: GEMINI.models[0] });

  const prompt = `یک پست کوتاه، هیجان‌انگیز و جذاب برای تلگرام به زبان فارسی برای این بازی فوتبال بنویس.
  اطلاعات بازی:
  - لیگ: ${event.comp}
  - تیم‌ها: ${event.title}
  - زمان شروع: ${kabulTime} (به وقت کابل)
  از ایموجی‌های مرتبط با فوتبال استفاده کن و حس هیجان را منتقل کن. فقط متن کپشن را برگردان.`;

  try {
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    console.error("خطا در جیمینای:", error.message);
    return `⚽ بازی ${event.title}\n🏆 لیگ: ${event.comp}\n⏰ زمان: ${kabulTime} به وقت کابل\n\nبرای تماشا از دکمه‌های زیر استفاده کنید.`;
  }
}

// ۲. تابع ساخت دکمه‌های شیشه‌ای
function buildInlineKeyboard(event) {
  const inlineKeyboard = [];
  const leagueData = LEAGUES.find(l => l.slug === event.league);

  // ردیف اول: نام لیگ
  inlineKeyboard.push([
    { text: `🏆 ${leagueData ? leagueData.name : event.comp}`, url: 'https://google.com' } // لینک رسمی لیگ
  ]);

  // ردیف دوم: شبکه‌های پخش‌کننده از channels.json
  const activeChannels = event.channels || [];
  let chButtons = [];
  try {
    const channelsData = JSON.parse(fs.readFileSync('channels.json', 'utf8'));
    const allChannels = channelsData.categories.flatMap(c => c.channels);
    
    chButtons = activeChannels.map(key => {
      const ch = allChannels.find(c => c.key === key);
      return ch ? { text: `📺 ${ch.name}`, url: ch.url } : null;
    }).filter(Boolean);
  } catch (e) {
    console.error("خطا در خواندن channels.json برای دکمه‌ها:", e.message);
  }

  // دکمه‌ها را در ردیف‌های ۳ تایی می‌چینیم
  for (let i = 0; i < chButtons.length; i += 3) {
    inlineKeyboard.push(chButtons.slice(i, i + 3));
  }

  // ردیف آخر: پلی‌لیست کامل پروژه
  if (PROJECT_PLAYLIST_URL) {
    inlineKeyboard.push([{ text: "📥 دریافت پلی‌لیست کامل پروژه", url: PROJECT_PLAYLIST_URL }]);
  }

  return inlineKeyboard;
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
        if (p.homeName === 'TBD' || p.awayName === 'TBD') continue;   // بازی‌های حذفی نامشخص

        // تنظیم زمان به وقت کابل
        const kabulTime = new Date(p.date).toLocaleString('fa-IR', { 
          timeZone: TIMEZONE, 
          month: 'long', 
          day: 'numeric', 
          hour: '2-digit', 
          minute: '2-digit' 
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
          channels,
          kabulTime 
        };

        // ۳. شرط استفاده از جیمینای: فقط اگر بازی در ۲۴ ساعت آینده باشد
        const hoursUntilMatch = (new Date(p.date) - new Date()) / (1000 * 60 * 60);
        if (hoursUntilMatch <= 24) {
          eventObj.caption = await generateCaption(eventObj, kabulTime);
        } else {
          eventObj.caption = `⚽ بازی ${eventObj.title}\n🏆 لیگ: ${eventObj.comp}\n⏰ زمان: ${kabulTime} به وقت کابل`; // کپشن موقت بدون جیمینای
        }

        // ۴. ساخت دکمه‌ها و اضافه کردن به آبجکت
        eventObj.inlineKeyboard = buildInlineKeyboard(eventObj);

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
  
  // نکته: حالا در فایل poll.mjs (یا هر فایلی که این خروجی را می‌گیرد)
  // می‌توانید از event.caption و event.inlineKeyboard استفاده کنید.
  return out;
}
