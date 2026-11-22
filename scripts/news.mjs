import { readJson, writeJson, KABUL_OFFSET_MS } from './lib.mjs';
import { NEWS } from './config.mjs';

const TOKEN = process.env.BOT_TOKEN;
const CHAT = process.env.CHANNEL_ID;
const ADMIN = process.env.ADMIN_ID;

if (!NEWS.enabled) { console.log('news disabled'); process.exit(0); }
if (!TOKEN || !CHAT) { console.error('Missing BOT_TOKEN / CHANNEL_ID'); process.exit(1); }

const now = Date.now();
const dayKey = new Date(now + KABUL_OFFSET_MS).toISOString().slice(0, 10);

const st = readJson('news-state.json', {});
st.seen ||= {};       // guid ← زمان دیدن
st.titles ||= {};     // عنوان نرمال‌شده ← زمان (برای حذف خبرهای تکراری از منابع مختلف)
st.seeded ||= {};     // موضوع‌هایی که اجرای اولشان انجام شده
if (st.day !== dayKey) { st.day = dayKey; st.countToday = 0; }
st.countToday ||= 0;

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
    items.push({ guid: tag('guid') || link, title, link, source, ts: Date.parse(tag('pubDate')) || now });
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

// تازه‌ترین‌ها، با رعایت سقف اجرا و سقف روزانه
fresh.sort((a, b) => b.ts - a.ts);
const room = Math.max(0, NEWS.maxPerDay - st.countToday);
const toSend = fresh.slice(0, Math.min(NEWS.maxPerRun, room)).reverse();

for (const n of toSend) {
  const text =
    `📰 ${n.topic.icon} ${n.title}\n` +
    (n.source ? `🗞 ${n.source}\n` : '') +
    `🔗 ${n.link}`;
  try {
    await tg('sendMessage', { chat_id: CHAT, text, disable_web_page_preview: true });
    st.countToday++;
    console.log('news posted:', n.title.slice(0, 60));
  } catch (e) {
    console.log('news post failed:', e.message);
    if (ADMIN && st.lastError !== e.message) {
      st.lastError = e.message;
      try { await tg('sendMessage', { chat_id: ADMIN, text: '⚠️ news: ' + e.message }); } catch {}
    }
  }
}

// پاک‌سازی ورودی‌های قدیمی (۳ روز)
const cutoff = now - 3 * 86400000;
for (const k of Object.keys(st.seen)) if (st.seen[k] < cutoff) delete st.seen[k];
for (const k of Object.keys(st.titles)) if (st.titles[k] < cutoff) delete st.titles[k];

writeJson('news-state.json', st);
