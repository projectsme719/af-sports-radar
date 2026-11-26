import fs from 'node:fs';
import {
  readJson, writeJson, safeId, isIranDomestic, loadChannels, resolveChannel,
  fmtTime, fmtDay, KABUL_OFFSET_MS, TYPE_ICON
} from './lib.mjs';
import {
  FINISHED, CANCELLED, LIVE, BROADCAST, DEFAULT_PROB, RECOMMEND_MIN, ALWAYS_CHANNELS
} from './config.mjs';
import { loadRules, ruleChannels, ruleChannelsTimed, autoChannels } from './rules.mjs';

const TOKEN = process.env.BOT_TOKEN;
const CHAT = process.env.CHANNEL_ID;
const BOT_USER = (process.env.BOT_USERNAME || '').replace(/^@/, '');
const APP = process.env.APP_SHORT_NAME;
const ADMIN = process.env.ADMIN_ID;
const FORCE_WEEKLY = process.env.FORCE_WEEKLY === 'true';

if (!TOKEN || !CHAT || !BOT_USER || !APP) {
  console.error('Missing env: BOT_TOKEN / CHANNEL_ID / BOT_USERNAME / APP_SHORT_NAME');
  process.exit(1);
}

const LEAD_MIN = 5;
const WEEKLY_HOUR = 8;          // به وقت کابل
const LINK_GRACE_MIN = 20;      // لینک مینی‌اپ تا چند دقیقه بعد از پایان زمانی فعال می‌ماند
const MAX_OVERRUN_MIN = 60;     // حداکثر تأخیر ویرایش وقتی بازی هنوز زنده است
const RULE_PROB = 0.8;          // احتمال شبکه‌هایی که قانون زمان‌بندی برایشان تعریف شده
const DEFAULT_DURATION = { football: 130, futsal: 100, fight: 240 };
const TYPES = Object.keys(DEFAULT_DURATION);

const now = Date.now();
const state = readJson('state.json', {});
state.posts ||= {};
state.weekly ||= '';
state.lastError ||= '';
state.lastApiError ||= '';

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const j = await r.json();
  if (!j.ok) {
    const e = new Error(`${method}: ${j.description}`);
    e.desc = j.description || '';
    throw e;
  }
  return j.result;
}

async function notifyAdmin(text) {
  if (!ADMIN) return;
  try { await tg('sendMessage', { chat_id: ADMIN, text: '⚠️ ' + text }); } catch {}
}

async function report(context, e) {
  const msg = `${context}: ${e.message}`;
  console.log('ERROR', msg);
  if (state.lastError !== msg) { state.lastError = msg; await notifyAdmin(msg); }
}

// ---------- خطاهای منابع داده (poll و fixtures) به ادمین ----------
const status = readJson('status.json', {});
status.matches ||= {};
const fx = readJson('data/fixtures-status.json', {});
const apiErr = [
  status.error ? 'poll: ' + status.error : '',
  ...Object.entries(fx.errors || {}).map(([k, v]) => `fixtures ${k}: ${v}`)
].filter(Boolean).join(' | ');
if (apiErr && state.lastApiError !== apiErr) { state.lastApiError = apiErr; await notifyAdmin(apiErr); }
if (!apiErr) state.lastApiError = '';

// ---------- جمع‌آوری مسابقات از همه‌ی ماژول‌ها ----------
const channels = loadChannels();
const rules = loadRules();
const merged = new Map();
const files = fs.existsSync('data') ? fs.readdirSync('data').filter(f => /^auto-.*\.json$/.test(f)) : [];
for (const f of files) for (const m of readJson('data/' + f, [])) if (m && m.id) merged.set(String(m.id), m);
for (const m of readJson('manual.json', [])) if (m && m.id) merged.set(String(m.id), m);

const matches = [];
for (const m of merged.values()) {
  if (m.skip || !m.title || !m.kickoff) continue;
  const type = TYPES.includes(m.type) ? m.type : 'football';
  if (!m.allowIran && isIranDomestic(m)) continue;

  const st = m.apiId ? status.matches[m.apiId] : null;
  let start = new Date(m.kickoff).getTime();
  if (st && st.date) {
    const s2 = new Date(st.date).getTime();
    if (Number.isFinite(s2)) start = s2;
  }
  if (!Number.isFinite(start)) continue;

  // ترکیب شبکه‌ها: قانون‌های زمان‌بندی + شبکه‌های خود مسابقه + خودکار از پلی‌لیست + ایرانی‌های ثابت
  const always = ALWAYS_CHANNELS[type] || [];
  const own = Array.isArray(m.channels) ? m.channels : (m.channel ? [m.channel] : []);
  const fromRules = ruleChannels({ league: m.league, type }, start, rules);
  const timedRules = new Set(ruleChannelsTimed({ league: m.league, type }, start, rules));   // فقط قانون‌های دارای ساعتِ منطبق
  const fromAuto = autoChannels(m.league, channels);
  const refs = [...fromRules, ...own, ...fromAuto, ...always];

  const cands = [];
  const seen = new Set();
  for (const ref of refs) {
    const ch = resolveChannel(ref, channels);
    if (!ch || seen.has(ch.key)) continue;
    seen.add(ch.key);
    cands.push({
      ref, name: ch.name,
      fa: always.includes(ref),            // شبکه‌ی ایرانی با گزارش فارسی
      link: ch.kind === 'link',            // لینک رسمی پخش‌کننده
      url: ch.url,
      rule: timedRules.has(ref)            // فقط قانونِ دارای ساعت امتیاز بالا می‌گیرد
    });
  }
  if (!cands.length) continue;

  // احتمال پخش: شبکه‌های محتمل‌تر اول می‌آیند و بالاترین، پیشنهاد می‌شود
  const probs = BROADCAST[m.league] || {};
  for (const c of cands) {
    let p = probs[c.ref] != null ? probs[c.ref] : DEFAULT_PROB;
    if (c.rule) p = Math.max(p, RULE_PROB);
    c.p = p;
  }
  if (m.recommend) {
    const rc = cands.find(c => c.ref === m.recommend);
    if (rc) rc.p = 1;                                // پیشنهاد دستی برای مسابقه‌های دستی
  }
  cands.sort((a, b) => b.p - a.p);                   // مرتب‌سازی پایدار است
  const rec = cands[0] && cands[0].p >= RECOMMEND_MIN ? cands[0].name : '';

  const dur = Number(m.durationMin) || DEFAULT_DURATION[type];
  matches.push({
    id: safeId(m.id), apiId: m.apiId, type, comp: m.comp || '', title: m.title, cands, rec,
    fa: cands.some(c => c.fa), link: cands.some(c => c.link),
    start, end: start + dur * 60000, st: st ? st.short : ''
  });
}
matches.sort((a, b) => a.start - b.start);

// فایل کنترل زمان لینک برای مینی‌اپ (ترتیب شبکه‌ها همان ترتیب دکمه‌هاست)
writeJson(
  'live.json',
  matches
    .filter(m => m.end > now - 6 * 3600000 && m.start < now + 9 * 86400000)
    .map(m => ({
      id: m.id, title: m.title, comp: m.comp, type: m.type,
      channels: m.cands.map(c => c.ref), start: m.start, end: m.end + LINK_GRACE_MIN * 60000
    }))
);

// ---------- ۱) لیست هفتگی (بدون دکمه) ----------
const kabul = new Date(now + KABUL_OFFSET_MS);
const sinceSat = (kabul.getUTCDay() + 1) % 7;
const weekKey = new Date(kabul.getTime() - sinceSat * 86400000).toISOString().slice(0, 10);

if (FORCE_WEEKLY || (kabul.getUTCHours() >= WEEKLY_HOUR && state.weekly !== weekKey)) {
  const upcoming = matches.filter(m => m.start > now && m.start < now + 7 * 86400000 && !CANCELLED.has(m.st));
  if (upcoming.length) {
    const chunks = [];
    let cur = '📅 برنامه‌ی مسابقات این هفته (به وقت کابل)\n';
    let lastDay = '';
    for (const m of upcoming) {
      let block = '';
      const day = fmtDay(m.start);
      if (day !== lastDay) { block += `\n🗓 ${day}\n`; lastDay = day; }
      block += `⏰ ${fmtTime(m.start)} | ${TYPE_ICON[m.type]} ${m.title}${m.comp ? ' — ' + m.comp : ''}\n`;
      if (m.rec) block += `⭐ شبکه‌ی پیشنهادی: ${m.rec}\n`;
      if ((cur + block).length > 3800) { chunks.push(cur); cur = ''; }
      cur += block;
    }
    cur += '\n🔔 سر ساعت هر مسابقه، پست پخش زنده همراه با دکمه‌ی شبکه‌ها ارسال می‌شود.';
    cur += '\n📲 برای تماشا به پلیر VLC نیاز دارید (راهنما: پیام سنجاق‌شده).';
    chunks.push(cur);

    try {
      for (const c of chunks) await tg('sendMessage', { chat_id: CHAT, text: c });
      state.weekly = weekKey;
      state.lastError = '';
      console.log('weekly list sent');
    } catch (e) {
      await report('weekly list', e);
    }
  }
}

// ---------- قالب متن پست‌ها ----------
const head = m => (m.comp ? `🏆 ${m.comp}\n` : '') + `${TYPE_ICON[m.type]} ${m.title}\n`;

const scoreOf = st =>
  st && st.hs != null && st.as != null && (LIVE.has(st.short) || FINISHED.has(st.short))
    ? `${st.hs} - ${st.as}`
    : '';

// p: { head, time, rec, fa, link }  |  st: وضعیت مسابقه (ممکن است نباشد)
function liveText(p, st) {
  const sc = scoreOf(st);
  const clock = st && st.clock && LIVE.has(st.short) ? ` (${st.clock})` : '';
  const hint = p.rec
    ? `⭐ بیشترین احتمال پخش: ${p.rec}\nاول این شبکه را چک کنید؛ اگر بازی را نداشت، شبکه‌ی بعدی را امتحان کنید 👇`
    : 'همه‌ی شبکه‌ها این بازی را پخش نمی‌کنند؛ یکی را انتخاب کنید و اگر بازی را نداشت، شبکه‌ی بعدی را امتحان کنید 👇';
  const faLine = p.fa
    ? '\n🎙 شبکه‌های ایرانی (دکمه‌های 🎙): اگر این بازی را پخش کنند، با گزارش فارسی است.'
    : '';
  const linkLine = p.link
    ? '\n🔗 دکمه‌های 🔗 به سایت رسمی پخش‌کننده می‌روند و به اشتراک خودتان نیاز دارند.'
    : '';
  return (
    '🔴 پخش زنده\n\n' + p.head + `⏰ ${p.time} (به وقت کابل)\n` +
    (sc ? `📊 نتیجه: ${sc}${clock}\n` : '') +
    '\n' + hint + faLine + linkLine +
    '\n\n📲 برای تماشا از شبکه‌های رایگان به پلیر VLC نیاز دارید (راهنما: پیام سنجاق‌شده)'
  );
}

function endedText(p, st) {
  const sc = scoreOf(st);
  return (
    '⏹ مسابقه تمام شد\n\n' + p.head +
    (sc ? `🏁 نتیجه‌ی نهایی: ${sc}\n` : '') +
    '\nپخش این مسابقه به پایان رسید. منتظر مسابقه‌ی بعدی باشید.'
  );
}

const cancelledText = p => '⚠️ مسابقه لغو یا به تعویق افتاد\n\n' + p.head + '\nپخشی برای این مسابقه انجام نمی‌شود.';

// ---------- ۲) پست پخش زنده سر ساعت ----------
for (const m of matches) {
  if (state.posts[m.id]) continue;
  if (FINISHED.has(m.st) || CANCELLED.has(m.st)) continue;
  if (now < m.start - LEAD_MIN * 60000 || now > m.end) continue;

  const parts = { head: head(m), time: fmtTime(m.start), rec: m.rec, fa: m.fa, link: m.link };
  const keyboard = m.cands.map((c, i) => [{
    text: (m.rec && i === 0 ? '⭐ ' : (c.link ? '🔗 ' : (c.fa ? '🎙 ' : '▶️ '))) + c.name,
    // لینک رسمی مستقیم به سایت می‌رود؛ بقیه از مسیر مینی‌اپ (و VLC)
    url: c.link ? c.url : `https://t.me/${BOT_USER}/${APP}?startapp=${m.id}__c${i}`
  }]);
  const st0 = m.apiId ? status.matches[m.apiId] : null;
  const text = liveText(parts, st0);

  try {
    const sent = await tg('sendMessage', { chat_id: CHAT, text, reply_markup: { inline_keyboard: keyboard } });
    state.posts[m.id] = {
      message_id: sent.message_id, apiId: m.apiId, end: m.end, ended: false, tries: 0,
      head: parts.head, time: parts.time, rec: parts.rec, fa: parts.fa, link: parts.link,
      keyboard, lastText: text
    };
    state.lastError = '';
    console.log('posted', m.id);
  } catch (e) {
    await report('post ' + m.id, e);
  }
}

// ---------- اصلاح لینک دکمه‌ها در پست‌های قبلی (اگر نام مینی‌اپ عوض شده باشد) ----------
const fixUrl = kb => kb.map(row => row.map(b =>
  b.url ? { ...b, url: b.url.replace(/^https:\/\/t\.me\/[^/]+\/[^?]+/, `https://t.me/${BOT_USER}/${APP}`) } : b
));

for (const [id, p] of Object.entries(state.posts)) {
  if (p.ended || !p.keyboard) continue;
  const fixed = fixUrl(p.keyboard);
  if (JSON.stringify(fixed) === JSON.stringify(p.keyboard)) continue;
  try {
    await tg('editMessageReplyMarkup', {
      chat_id: CHAT, message_id: p.message_id, reply_markup: { inline_keyboard: fixed }
    });
    p.keyboard = fixed;
  } catch (e) {
    if (/not modified|not found/i.test(e.desc || '')) p.keyboard = fixed;
    else await report('fix keyboard ' + id, e);
  }
}

// ---------- ۳) به‌روزرسانی نتیجه‌ی زنده در پست‌های در جریان ----------
for (const [id, p] of Object.entries(state.posts)) {
  if (p.ended || !p.apiId) continue;
  const st = status.matches[p.apiId];
  if (!st || !LIVE.has(st.short)) continue;

  const text = liveText(p, st);
  if (text === p.lastText) continue;
  try {
    await tg('editMessageText', {
      chat_id: CHAT, message_id: p.message_id, text,
      reply_markup: { inline_keyboard: p.keyboard }       // بدون این، دکمه‌ها حذف می‌شوند
    });
    p.lastText = text;
  } catch (e) {
    if (/message is not modified/i.test(e.desc || '')) p.lastText = text;
    else if (!/message to edit not found/i.test(e.desc || '')) await report('live update ' + id, e);
  }
}

// ---------- ۴) ویرایش پست بعد از پایان مسابقه ----------
for (const [id, p] of Object.entries(state.posts)) {
  if (p.ended) continue;
  const st = p.apiId ? status.matches[p.apiId] : null;
  const finished = st && FINISHED.has(st.short);
  const cancelled = st && CANCELLED.has(st.short);
  const live = st && LIVE.has(st.short);

  if (!(now >= p.end || finished || cancelled)) continue;
  if (live && !finished && !cancelled && now < p.end + MAX_OVERRUN_MIN * 60000) continue;

  try {
    await tg('editMessageText', {
      chat_id: CHAT,
      message_id: p.message_id,
      text: cancelled ? cancelledText(p) : endedText(p, st),
      reply_markup: { inline_keyboard: [] }
    });
    p.ended = true;
    console.log('ended', id);
  } catch (e) {
    p.tries = (p.tries || 0) + 1;
    const gone = /message to edit not found|message is not modified/i.test(e.desc || '');
    if (gone || p.tries >= 5) p.ended = true;
    if (!gone) await report('edit ' + id, e);
  }
}

for (const [id, p] of Object.entries(state.posts)) {
  if (p.ended && p.end < now - 3 * 86400000) delete state.posts[id];
}

writeJson('state.json', state);
