import { readJson, safeId } from '../lib.mjs';
import { FIGHT, TIMEZONE, PROJECT_PLAYLIST_URL, TELEGRAM_CHANNEL_ID } from '../config.mjs';
import { GoogleGenerativeAI } from "@google/generative-ai";
import channelsData from '../../channels.json' assert { type: "json" };

const compact = d => d.toISOString().slice(0, 10).replace(/-/g, '');

// تابع دریافت اطلاعات از ESPN (بدون تغییر)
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

// ۱. تابع تولید کپشن با استفاده از جیمینای
async function generateCaption(event, kabulTime) {
  // دریافت کلید API از تنظیمات یا متغیرهای محیطی
  const apiKey = process.env.GEMINI_API_KEY || global.GEMINI_API_KEY || 'YOUR_API_KEY'; 
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-pro" });

  const prompt = `یک پست کوتاه، هیجان‌انگیز و جذاب برای تلگرام به زبان فارسی برای این رویداد رزمی بنویس.
  اطلاعات رویداد:
  - عنوان: ${event.title}
  - سازمان/لیگ: ${event.comp}
  - زمان شروع: ${kabulTime} (به وقت کابل)
  از ایموجی‌های مناسب (مثل 🥊، 🔥) استفاده کن و حس هیجان را منتقل کن. فقط متن کپشن را برگردان.`;

  try {
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    console.error("خطا در جیمینای:", error.message);
    // کپشن پیش‌فرض در صورت خطای جیمینای
    return `🥊 رویداد ${event.title}\n🏆 سازمان: ${event.comp}\n⏰ زمان: ${kabulTime} به وقت کابل\n\nبرای تماشا از لینک‌های زیر استفاده کنید.`;
  }
}

// ۲. تابع ساخت دکمه‌های شیشه‌ای (Inline Keyboard)
function buildInlineKeyboard(event) {
  const inlineKeyboard = [];

  // ردیف اول: لینک سازمان و زمان
  inlineKeyboard.push([
    { text: `🏆 ${event.comp || 'رویداد رزمی'}`, url: 'https://www.ufc.com' }, // لینک سایت رسمی UFC
    { text: `⏰ به وقت کابل`, callback_data: "ignore" }
  ]);

  // ردیف دوم: شبکه‌های پخش‌کننده اختصاصی این رویداد
  const fightChannels = channelsData.fight?.channels || [];
  const activeChannels = fightChannels.filter(ch => event.channels.includes(ch.key));
  
  if (activeChannels.length > 0) {
    const channelButtons = activeChannels.map(ch => ({ text: `📺 ${ch.name}`, url: ch.url }));
    inlineKeyboard.push(channelButtons);
  }

  // ردیف سوم: پلی‌لیست پروژه و شبکه‌های فارسی (پیش‌فرض)
  const mainChannels = channelsData.main?.channels || [];
  const varzesh = mainChannels.find(c => c.key === 'irib_varzesh');
  const tv3 = mainChannels.find(c => c.key === 'irib_tv3');

  const bottomRow = [];
  if (PROJECT_PLAYLIST_URL) bottomRow.push({ text: "📥 پلی‌لیست کامل", url: PROJECT_PLAYLIST_URL });
  if (varzesh) bottomRow.push({ text: "🇮🇷 شبکه ورزش", url: varzesh.url });
  if (tv3) bottomRow.push({ text: "🇮🇷 شبکه ۳", url: tv3.url });

  if (bottomRow.length > 0) inlineKeyboard.push(bottomRow);

  return inlineKeyboard;
}

// تابع اصلی اجرا (دریافت اطلاعات، آماده‌سازی و ارسال)
export default async function run(bot) { // پارامتر bot اضافه شد
  const manual = readJson('data/fight.json', [])
    .filter(m => m && m.id && m.title && m.kickoff)
    .map(m => ({
      id: 'fight_' + safeId(m.id),
      type: 'fight',
      comp: m.comp || '',
      title: m.title,
      kickoff: m.kickoff,
      durationMin: Number(m.durationMin) || FIGHT.durationMin,
      channels: Array.isArray(m.channels) && m.channels.length ? m.channels : FIGHT.channels
    }));
  
  const auto = FIGHT.useEspn ? await espn() : [];
  const allEvents = [...auto, ...manual];
  
  const finalEvents = [];

  // پردازش هر رویداد برای اضافه کردن کپشن و دکمه‌ها
  for (const e of allEvents) {
    // تنظیم زمان به وقت کابل
    const kabulTime = new Date(e.kickoff).toLocaleString('fa-IR', { 
      timeZone: TIMEZONE, 
      weekday: 'long', 
      month: 'long', 
      day: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit' 
    });

    // دریافت کپشن از جیمینای و ساخت دکمه‌ها
    const caption = await generateCaption(e, kabulTime);
    const inlineKeyboard = buildInlineKeyboard(e);

    // اطلاعات نهایی رویداد
    const finalEvent = { ...e, caption, inlineKeyboard };
    finalEvents.push(finalEvent);

    // اگر ربات تلگرام به تابع پاس داده شده باشد، مستقیماً پست را ارسال می‌کند
    if (bot && bot.telegram && TELEGRAM_CHANNEL_ID) {
      try {
        await bot.telegram.sendMessage(TELEGRAM_CHANNEL_ID, caption, {
          reply_markup: { inline_keyboard: inlineKeyboard }
        });
        console.log(`✅ پست رویداد ${e.title} با موفقیت ارسال شد.`);
      } catch (err) {
        console.error(`❌ خطا در ارسال پست ${e.title}:`, err.message);
      }
    }
  }

  // آرایه غنی‌شده را برمی‌گرداند تا اسکریپت اصلی هم بتواند از آن استفاده کند
  return finalEvents;
}
