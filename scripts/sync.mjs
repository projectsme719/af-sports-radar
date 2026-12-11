import fs from "fs";
import path from "path";

const M3U_URL = "https://iptv-org.github.io/iptv/categories/sports.m3u";
const CHANNELS_API = "https://iptv-org.github.io/api/channels.json";

const KEYS = (process.env.GEMINI_API_KEYS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const BOT_TOKEN = process.env.BOT_TOKEN || "";
const CHANNEL_ID = process.env.CHANNEL_ID || "";

function parseM3U(text) {
  const lines = text.split("\n");
  const list = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith("#EXTINF:")) {
      const nameMatch = line.match(/,(.+)$/);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/);
      const idMatch = line.match(/tvg-id="([^"]*)"/);
      current = {
        name: nameMatch ? nameMatch[1].trim() : "Unknown",
        logo: logoMatch ? logoMatch[1] : "",
        tvgId: idMatch ? idMatch[1] : "",
        url: ""
      };
    } else if (line && !line.startsWith("#") && current) {
      current.url = line;
      list.push(current);
      current = null;
    }
  }
  return list;
}

async function callGeminiWithRotation(prompt) {
  if (!KEYS.length) return null;
  for (let i = 0; i < KEYS.length; i++) {
    const key = KEYS[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });
      if (res.status === 429 || res.status === 403) continue;
      if (!res.ok) continue;
      const data = await res.json();
      const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (txt) return JSON.parse(txt);
    } catch {
      // به کلید بعدی برو
    }
  }
  return null;
}

async function main() {
  const [m3uRes, chRes] = await Promise.all([fetch(M3U_URL), fetch(CHANNELS_API)]);
  const m3uText = await m3uRes.text();
  const channelsMeta = chRes.ok ? await chRes.json() : [];

  const metaMap = new Map(channelsMeta.map((c) => [c.id, c]));
  const sportsChannels = parseM3U(m3uText).map((ch) => {
    const meta = metaMap.get(ch.tvgId);
    return {
      ...ch,
      country: meta?.country || "INT",
      logo: ch.logo || meta?.logo || ""
    };
  });

  // نمونه ورودی برای کاهش مصرف API (در نسخه کامل، RSS/منابع را قبلش اینجا فیلتر کنید)
  const sampleChannels = sportsChannels.slice(0, 120).map((c) => ({
    name: c.name,
    country: c.country,
    url: c.url
  }));

  const prompt = `
تو یک دستیار برنامه‌ریزی ورزشی هستی. فهرست کانال‌های ورزشی زیر را ببین و حداکثر 10 کانال مناسب برای پوشش مسابقات بین‌المللی (بدون محدودیت زبان) انتخاب کن و خروجی JSON با کلید "items": [{"title":"","kabul_time":"","channel":"","url":""}] بده. اگر رویداد قطعی جدیدی در ورودی نیست، لیست پیشنهادی کانال‌های فعال را برگردان.
داده: ${JSON.stringify(sampleChannels.slice(0, 40))}
`;

  const aiResult = await callGeminiWithRotation(prompt);

  const output = {
    updated_at_utc: new Date().toISOString(),
    total_sports_channels: sportsChannels.length,
    events: aiResult?.items || [],
    channels: sportsChannels.slice(0, 200)
  };

  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync(path.join("public", "schedule.json"), JSON.stringify(output, null, 2));

  if (BOT_TOKEN && CHANNEL_ID) {
    const msg =
      `🏅 آپدیت رادار ورزش افغانستان\n` +
      `تعداد کانال‌های ورزشی بررسی‌شده: ${output.total_sports_channels}\n` +
      `زمان (UTC): ${output.updated_at_utc}`;
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHANNEL_ID, text: msg })
    });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
