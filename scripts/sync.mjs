import fs from "fs";
import path from "path";

const M3U_URL = "https://iptv-org.github.io/iptv/categories/sports.m3u";
const CHANNELS_API = "https://iptv-org.github.io/api/channels.json";

const GOOGLE_NEWS_FEEDS = [
  "https://news.google.com/rss/search?q=Afghanistan+cricket+match+OR+fight+OR+ONE+Championship+OR+futsal&hl=en-US&gl=US&ceid=US:en",
  "https://news.google.com/rss/search?q=Rashid+Khan+OR+Rahmanullah+Gurbaz+OR+Afghanistan+national+sports&hl=en-US&gl=US&ceid=US:en",
  "https://news.google.com/rss/search?q=%D9%88%D8%B1%D8%B2%D8%B4+%D8%A7%D9%81%D8%BA%D8%A7%D9%86%D8%B3%D8%AA%D8%A7%D9%86+OR+%D9%85%D8%B3%D8%A7%D8%A8%D9%82%D9%87+OR+%D9%85%D8%A8%D8%A7%D8%B1%D8%B2%D9%87&hl=fa&gl=AF&ceid=AF:fa",
  "https://news.google.com/rss/search?q=%D8%A7%D9%81%D8%BA%D8%A7%D9%86%D8%B3%D8%AA%D8%A7%D9%86+%D9%84%D9%88%D8%A8%D9%87+OR+%D8%B3%D8%A7%D9%84%DB%8C%D8%A7%D9%84&hl=ps&gl=AF&ceid=AF:ps"
];

const KEYS = (process.env.GEMINI_API_KEYS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const BOT_TOKEN = process.env.BOT_TOKEN || "";
const CHANNEL_ID = process.env.CHANNEL_ID || "";
const FORCE_NOTIFY = process.env.FORCE_NOTIFY === "true";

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

function decodeXml(str) {
  return str
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

async function fetchGoogleNewsEvents() {
  const results = [];
  for (const url of GOOGLE_NEWS_FEEDS) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
      for (const m of items.slice(0, 12)) {
        const block = m[1];
        const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
        const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "");
        const pubDate = decodeXml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "");
        if (title) results.push({ title, link, pubDate });
      }
    } catch {
      // ادامه با سایر فیدها
    }
  }
  const seen = new Set();
  return results.filter((r) => {
    const k = r.title.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 20);
}

async function callGeminiWithRotation(prompt) {
  if (!KEYS.length) return null;
  for (const key of KEYS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`;
    try {
      const res = await fetch(endpoint, {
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
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return JSON.parse(text);
    } catch {
      // کلید بعدی
    }
  }
  return null;
}

function matchAllChannels(broadcasters, sportsChannels) {
  const hints = (broadcasters || []).map((b) => b.toLowerCase().trim()).filter(Boolean);
  const fallbackHints = ["sport", "espn", "willow", "ten", "star", "bein", "dazn", "sky", "fox", "tnt"];
  const activeHints = hints.length ? hints : fallbackHints;

  return sportsChannels
    .filter((ch) => {
      const name = ch.name.toLowerCase();
      return activeHints.some((h) => name.includes(h));
    })
    .slice(0, 25);
}

function computeStatus(startIso, nowMs) {
  if (!startIso) return "upcoming";
  const t = Date.parse(startIso);
  if (Number.isNaN(t)) return "upcoming";
  const diffMin = (nowMs - t) / 60000;
  if (diffMin >= -15 && diffMin <= 240) return "live";
  if (diffMin < -15) return "upcoming";
  return "finished";
}

function formatKabul(iso) {
  if (!iso) return "نامشخص";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "نامشخص";
  return new Intl.DateTimeFormat("fa-AF", {
    timeZone: "Asia/Kabul",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(d);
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

  const rawNews = await fetchGoogleNewsEvents();
  let parsedEvents = [];

  if (rawNews.length > 0) {
    const prompt = `
از تیترهای گوگل زیر فقط مسابقات، مبارزات یا رویدادهای ورزشی مرتبط با افغانستان (یا ورزشکاران افغان) را استخراج کن.
برای هر رویداد:
- title: عنوان کوتاه به فارسی
- start_iso: زمان شروع تقریبی یا دقیق به ISO-8601 (در صورت نامشخص بودن، رشته خالی "")
- broadcasters: آرایه‌ای از نام شبکه‌های احتمالی پخش‌کننده (مثلاً ["Willow", "ESPN", "PTV", "ONE"])
خروجی دقیقاً JSON با کلید "events" باشد.
داده: ${JSON.stringify(rawNews)}
`;
    const ai = await callGeminiWithRotation(prompt);
    if (Array.isArray(ai?.events)) parsedEvents = ai.events;
  }

  if (parsedEvents.length === 0 && rawNews.length > 0) {
    parsedEvents = rawNews.slice(0, 5).map((n) => ({
      title: n.title,
      start_iso: "",
      broadcasters: []
    }));
  }

  const outPath = path.join("public", "schedule.json");
  let previousEvents = [];
  if (fs.existsSync(outPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(outPath, "utf8"));
      previousEvents = Array.isArray(prev.events) ? prev.events : [];
    } catch {
      previousEvents = [];
    }
  }

  const nowMs = Date.now();
  const mergedMap = new Map();

  for (const ev of [...previousEvents, ...parsedEvents]) {
    const key = (ev.title || "").trim().toLowerCase();
    if (!key) continue;
    const broadcasters = Array.isArray(ev.broadcasters) ? ev.broadcasters : [];
    const matchedChannels = matchAllChannels(broadcasters, sportsChannels);
    const status = computeStatus(ev.start_iso, nowMs);

    mergedMap.set(key, {
      title: ev.title.trim(),
      start_iso: ev.start_iso || "",
      kabul_time: formatKabul(ev.start_iso),
      broadcasters,
      status,
      channels: matchedChannels.length ? matchedChannels : (ev.channels || [])
    });
  }

  let events = [...mergedMap.values()].filter((e) => e.status !== "finished").slice(0, 20);
  if (events.length === 0 && previousEvents.length > 0) {
    events = previousEvents.slice(0, 10);
  }

  const leagueHints = [
    { league: "Premier League", keys: ["premier", "epl", "sky sports", "tnt"] },
    { league: "La Liga", keys: ["laliga", "la liga", "movistar", "bein"] },
    { league: "Bundesliga", keys: ["bundesliga", "sky", "dazn"] },
    { league: "Serie A", keys: ["serie a", "dazn", "sky"] },
    { league: "Ligue 1", keys: ["ligue 1", "bein", "dazn"] },
    { league: "Champions League", keys: ["champions", "ucl", "bein", "tnt"] }
  ];

  const european_leagues = leagueHints.map(({ league, keys }) => ({
    title: `پخش ${league}`,
    league,
    status: "live",
    kabul_time: "به‌روزرسانی خودکار",
    channels: sportsChannels
      .filter((ch) => keys.some((k) => ch.name.toLowerCase().includes(k)))
      .slice(0, 8)
  }));

  const combatChannels = sportsChannels
    .filter((ch) =>
      ["ufc", "mma", "fight", "combat", "box", "one", "dazn"].some((k) =>
        ch.name.toLowerCase().includes(k)
      )
    )
    .slice(0, 12);

  const combat_events = [
    {
      title: "مبارزات مهم رزمی جهان (ONE / UFC / Boxing)",
      status: "live",
      kabul_time: "برنامه‌ریزی جهانی",
      channels: combatChannels
    }
  ];

  const output = {
    updated_at_utc: new Date(nowMs).toISOString(),
    updated_at_kabul: formatKabul(new Date(nowMs).toISOString()),
    total_sports_channels: sportsChannels.length,
    news_fetched: rawNews.length,
    events,
    news: rawNews.map((n) => ({
      title: n.title,
      link: n.link,
      kabul_time: n.pubDate || ""
    })),
    european_leagues,
    combat_events
  };

  console.log(
    JSON.stringify({
      news_fetched: rawNews.length,
      gemini_keys_count: KEYS.length,
      events_count: events.length,
      live_count: events.filter((e) => e.status === "live").length
    })
  );

  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));

  const liveEvents = events.filter((e) => e.status === "live");
  const notifyList = liveEvents.length ? liveEvents : (FORCE_NOTIFY ? events.slice(0, 3) : []);

  if (BOT_TOKEN && CHANNEL_ID && notifyList.length > 0) {
    const lines = [
      `📡 رادار ورزش افغانستان`,
      `🕒 کابل: ${output.updated_at_kabul}`,
      ``
    ];
    for (const ev of notifyList) {
      lines.push(`🏅 ${ev.title} (${ev.kabul_time})`);
      for (const ch of (ev.channels || []).slice(0, 6)) {
        lines.push(`  • ${ch.name}: ${ch.url}`);
      }
    }
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: CHANNEL_ID,
        text: lines.join("\n").slice(0, 3900)
      })
    });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
