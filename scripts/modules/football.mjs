import { GoogleGenerativeAI } from "@google/generative-ai";
import { TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID, GEMINI_API_KEY } from '../../config.mjs'; // مسیر را چک کنید
import { LEAGUES, LEAGUE_CHANNELS, PROJECT_PLAYLIST_URL } from '../../config.mjs';
import channelsData from '../../channels.json' assert { type: "json" };

// ۱. راه‌اندازی جیمینای
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-pro" });

// ۲. تابع تولید کپشن با جیمینای
async function generateCaption(event, kabulTime) {
    const prompt = `یک پست جذاب، کوتاه و هیجان‌انگیز برای تلگرام به زبان فارسی برای این بازی فوتبال بنویس.
    اطلاعات بازی:
    - لیگ: ${event.leagueName}
    - تیم‌ها: ${event.homeTeam} vs ${event.awayTeam}
    - زمان شروع: ${kabulTime} (به وقت کابل)
    از ایموجی‌های مرتبط با فوتبال استفاده کن و حس هیجان را منتقل کن. فقط متن کپشن را برگردان.`;

    try {
        const result = await model.generateContent(prompt);
        return result.response.text();
    } catch (error) {
        console.error("خطا در جیمینای:", error);
        return `🔥 بازی ${event.homeTeam} و ${event.awayTeam} در لیگ ${event.leagueName}\n⏰ زمان: ${kabulTime} به وقت کابل`;
    }
}

// ۳. تابع اصلی پردازش مسابقه و ارسال به تلگرام
export async function processAndSendEvent(bot, event) {
    // تنظیم زمان به وقت کابل
    const eventDate = new Date(event.date);
    const kabulTime = eventDate.toLocaleTimeString('fa-IR', { timeZone: 'Asia/Kabul', hour: '2-digit', minute: '2-digit' });
    
    // دریافت کپشن از جیمینای
    const caption = await generateCaption(event, kabulTime);

    // ۴. ساخت دکمه‌های شیشه‌ای (Inline Keyboard)
    const inlineKeyboard = [];

    // ردیف اول: لینک لیگ و زمان
    const leagueInfo = LEAGUES.find(l => l.id === event.leagueId);
    inlineKeyboard.push([
        { text: `🏆 ${leagueInfo ? leagueInfo.faName : 'لیگ'}`, url: leagueInfo ? leagueInfo.url : 'https://google.com' },
        { text: `⏰ ساعت ${kabulTime} (کابل)`, callback_data: "ignore" }
    ]);

    // ردیف دوم: شبکه‌های پخش‌کننده بازی
    const broadcasterKeys = LEAGUE_CHANNELS[event.leagueId] || [];
    const broadcasterButtons = broadcasterKeys.map(key => {
        const ch = channelsData.football.channels.find(c => c.key === key);
        return ch ? { text: `📺 ${ch.name}`, url: ch.url } : null;
    }).filter(Boolean);
    
    if (broadcasterButtons.length > 0) {
        inlineKeyboard.push(broadcasterButtons);
    }

    // ردیف سوم: پلی‌لیست پروژه و شبکه‌های فارسی (پیش‌فرض)
    const iribVarzesh = channelsData.main.channels.find(c => c.key === 'irib_varzesh');
    const iribTv3 = channelsData.main.channels.find(c => c.key === 'irib_tv3');

    inlineKeyboard.push([
        { text: "📥 پلی‌لیست کامل پروژه", url: PROJECT_PLAYLIST_URL },
        { text: `🇮🇷 ${iribVarzesh ? iribVarzesh.name : 'شبکه ورزش'}`, url: iribVarzesh ? iribVarzesh.url : '#' },
        { text: `🇮🇷 ${iribTv3 ? iribTv3.name : 'شبکه ۳'}`, url: iribTv3 ? iribTv3.url : '#' }
    ]);

    // ۵. ارسال پست به کانال تلگرام
    try {
        await bot.telegram.sendMessage(TELEGRAM_CHANNEL_ID, caption, {
            reply_markup: {
                inline_keyboard: inlineKeyboard
            }
        });
        console.log(`✅ پست بازی ${event.homeTeam} با موفقیت ارسال شد.`);
    } catch (error) {
        console.error("خطا در ارسال به تلگرام:", error);
    }
}
