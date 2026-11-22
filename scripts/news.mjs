import { readJson, writeJson, KABUL_OFFSET_MS } from './lib.mjs';
import { NEWS, GEMINI } from './config.mjs';
import { translateHeadlines } from './gemini.mjs';

const TOKEN = process.env.BOT_TOKEN;
const CHAT = process.env.CHANNEL_ID;
const ADMIN = process.env.ADMIN_ID;

if (!NEWS.enabled) { console.log('news disabled'); process.exit(0); }
if (!TOKEN || !CHAT) { console.error('Missing BOT_TOKEN / CHANNEL_ID'); process.exit(1); }

const now = Date.now();
const dayKey = new Date(now + KABUL_OFFSET_MS).toISOString().slice(0, 10);

const st = readJson('news-state.json', {});
st.seen ||= {};       // guid ← زمان دیدن
st.titles ||= {};     // عنوان نرمال‌شده ← زمان (حذف خبرهای تکراری از منابع مختلف)
st.seeded ||= {};     // موضوع‌هایی که اجرای اولشان انجام شده
st.lastError ||= '';
if (st.day !== dayKey) { st.day = dayKey; st.countToday = 0; }
st.countToday ||= 0;
if (!st.gemini || st.gemini.day !== dayKey) st.gemini = { day: dayKey, calls: 0 };

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&').trim();

function parseItems(xml) {
  const items = [];
  for (const block of xml.split('<item>').slice(1)) {
    const body = block.split('</item>')[0];
    const tag = n => {
      const m = body.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`));
      return m ? decode(m[1]) : '';
    };
    const link = tag('link');
    const source = tag('source');
    let title = tag('title');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));

    // عکس (اگر فید داشته باشد؛ گوگل نیوز معمولاً ندارد)
    const imgM =
      body.match(/<media:content[^>]*url="([^"]+)"/) ||
      body.match(/<enclosure[^>]*url="([^"]+)"/) ||
      decode(body).match(/<img[^>]+src=["']([^"']+)["']/i);
    const image = imgM && /^https?:\/\//.test(imgM[1]) ? imgM[1] : '';

    items.push({ guid: tag('guid') || link, title, link, source, image, ts: Date.parse(tag('pubDate')) || now });
  }
  return items;
}

const norm = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 50);

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}

async function alertOnce(msg) {
  console.log('ALERT', msg);
  if (ADMIN && st.lastError !== msg) {
    st.lastError = msg;
    try { await tg('sendMessage', { chat_id: ADMIN, text: '⚠️ ' + msg }); } catch {}
  }
}

// ---------- ۱) خواندن فیدها ----------
const fresh = [];
for (const topic of NEWS.topics) {
  try {
    const { hl, gl, ceid } = topic.locale;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(topic.q)}&hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const items = parseItems(await r.text());
    const isFirstRun = !st.seeded[topic.key];

    for (const it of items) {
      if (!it.guid || !it.title || st.seen[it.guid]) continue;
      st.seen[it.guid] = now;
      const key = norm(it.title);
      const dup = key && st.titles[key];
      if (key) st.titles[key] = now;
      if (isFirstRun || dup) continue;               // اجرای اول و تکراری‌ها: فقط ثبت، بدون ارسال
      fresh.push({ ...it, topic });
    }
    st.seeded[topic.key] = true;
    console.log('news', topic.key, items.length, 'items');
  } catch (e) {
    console.log('news', topic.key, 'failed:', e.message);
  }
}

// ---------- ۲) انتخاب تازه‌ترین‌ها با رعایت سقف‌ها ----------
fresh.sort((a, b) => b.ts - a.ts);
const room = Math.max(0, NEWS.maxPerDay - st.countToday);
const toSend = fresh.slice(0, Math.min(NEWS.maxPerRun, room)).reverse();

// ---------- ۳) ترجمه‌ی همه‌ی کپشن‌ها با «یک» درخواست Gemini ----------
let captions = [];
if (toSend.length && GEMINI.enabled) {
  if (!process.env.GEMINI_API_KEY) {
    await alertOnce('gemini: GEMINI_API_KEY is not set');
  } else if (st.gemini.calls >= GEMINI.maxCallsPerDay) {
    await alertOnce('gemini: daily call cap reached');
  } else {
    st.gemini.calls++;
    try {
      const out = await translateHeadlines(toSend.map(n => ({ topic: n.topic.title, headline: n.title })), GEMINI);
      captions = out.texts;
      console.log('gemini ok via', out.model);
    } catch (e) {
      await alertOnce('gemini: ' + e.message);
    }
  }
}

// ---------- ۴) ارسال (بدون لینک؛ با عکس اگر باشد) ----------
for (let i = 0; i < toSend.length; i++) {
  const n = toSend[i];
  let caption = captions[i] ? String(captions[i]).trim() : '';
  if (!caption) {
    if (!GEMINI.fallbackToEnglish) continue;
    caption = n.title;
  }
  caption = caption.slice(0, 700);
  const text = `${n.topic.icon} ${caption}` + (n.source ? `\n\n🗞 ${n.source}` : '');
  const img = n.image || n.topic.fallbackImage || '';

  try {
    if (img) {
      try {
        await tg('sendPhoto', { chat_id: CHAT, photo: img, caption: text.slice(0, 1000) });
      } catch {
        await tg('sendMessage', { chat_id: CHAT, text });     // اگر عکس نامعتبر بود، فقط متن
      }
    } else {
      await tg('sendMessage', { chat_id: CHAT, text });
    }
    st.countToday++;
    console.log('news posted:', caption.slice(0, 60));
  } catch (e) {
    await alertOnce('news post: ' + e.message);
  }
}

// پاک‌سازی ورودی‌های قدیمی (۳ روز)
const cutoff = now - 3 * 86400000;
for (const k of Object.keys(st.seen)) if (st.seen[k] < cutoff) delete st.seen[k];
for (const k of Object.keys(st.titles)) if (st.titles[k] < cutoff) delete st.titles[k];

writeJson('news-state.json', st);
