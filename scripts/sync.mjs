import fs from "fs";
import path from "path";

const M3U_URL = "https://iptv-org.github.io/iptv/categories/sports.m3u";
const CHANNELS_API = "https://iptv-org.github.io/api/channels.json";

const RSS_FEEDS = [
  "https://www.espn.com/espn/rss/news",
  "https://feeds.bbci.co.uk/sport/rss.xml",
  "https://www.onefc.com/feed/"
];

const KEYWORDS = [
  "afghan", "afghanistan", "rashid", "nabi", "rahmanullah", "gurbaz",
  "one championship", "mma", "ufc", "futsal", "volleyball", "cricket",
  "افغان", "افغانستان"
];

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

async function fetchRssTitles() {
  const titles = [];
  for (const feed of RSS_FEEDS) {
    try {
      const res = await fetch(feed, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const xml = await res.text();
      const matches = [...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]>|<title>(.*?)<\/title>/g)];
      for (const m of matches) {
        const t = (m[1] || m[2] || "").trim();
        if (t && !t.toLowerCase().includes("rss") && !t.toLowerCase().includes("espn")) {
          titles.push(t);
        }
      }
    } catch {
      // ادامه با سایر فیدها
    }
  }
  const unique = [...new Set(titles)];
  const matched = unique.filter((t) =>
    KEYWORDS.some((k) => t.toLowerCase().includes(k))
  );
  return matched.length ? matched.slice(0, 20) : unique.slice(0, 8);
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
      // کلید بعدی
    }
  }
  return null;
}

function toKabulTime(iso) {
  return new Intl.DateTimeFormat("fa-AF", {
    timeZone: "Asia/Kabul",
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(iso));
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

  const headlines = await fetchRssTitles();
  const sampleChannels = sportsChannels.slice(0, 60).map((c) => ({
    name: c.name,
    country: c.country,
    url: c.url
  }));

  const prompt = `
تیترهای ورزشی زیر را بررسی کن و حداکثر 8 مورد مهم (اولویت با افغانستان/ورزشکاران افغان) را به فارسی خلاصه کن و برای هر کدام یک کانال پیشنهادی از لیست بده.
خروجی دقیقاً JSON با کلید "items": [{"title":"","kabul_time":"","channel":"","url":""}] باشد.
تیترها: ${JSON.stringify(headlines)}
کانال‌ها: ${JSON.stringify(sampleChannels)}
`;

  const aiResult = await callGeminiWithRotation(prompt);
  const nowIso = new Date().toISOString();

  const output = {
    updated_at_utc: nowIso,
    updated_at_kabul: toKabulTime(nowIso),
    total_sports_channels: sportsChannels.length,
    headlines_checked: headlines.length,
    events: Array.isArray(aiResult?.items) ? aiResult.items : [],
    channels: sportsChannels.slice(0, 250)
  };

  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync(path.join("public", "schedule.json"), JSON.stringify(output, null, 2));

  if (BOT_TOKEN && CHANNEL_ID) {
    const lines = [
      `🏅 آپدیت رادار ورزش افغانستان`,
      `🕒 کابل: ${output.updated_at_kabul}`,
      `📺 کانال‌های ورزشی: ${output.total_sports_channels}`,
      ``
    ];
    for (const ev of output.events.slice(0, 5)) {
      lines.push(`• ${ev.title} (${ev.channel || "عمومی"})`);
    }
    const msg = lines.join("\n").slice(0, 3900);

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
