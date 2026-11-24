import fs from 'node:fs';
import {
  readJson, writeJson, safeId, isIranDomestic, loadChannels, resolveChannel,
  fmtTime, fmtDay, KABUL_OFFSET_MS, TYPE_ICON
} from './lib.mjs';
import {
  FINISHED, CANCELLED, LIVE, BROADCAST, DEFAULT_PROB, RECOMMEND_MIN, ALWAYS_CHANNELS
} from './config.mjs';

const TOKEN = process.env.BOT_TOKEN;
const CHAT = process.env.CHANNEL_ID;
const BOT_USER = (process.env.BOT_USERNAME || '').replace(/^@/, '');
const APP = process.env.APP_SHORT_NAME;
const ADMIN = process.env.ADMIN_ID;
const FORCE_WEEKLY = process.env.FORCE_WEEKLY === 'true';

if (!TOKEN || !CHAT || !BOT_USER || !APP) {
  console.error('Missing env');
  process.exit(1);
}

const LEAD_MIN = 5;
const WEEKLY_HOUR = 8; 
const LINK_GRACE_MIN = 20; 
const MAX_OVERRUN_MIN = 60; 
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
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const j = await r.json();
  if (!j.ok) { const e = new Error(`${method}: ${j.description}`); e.desc = j.description; throw e; }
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

const status = readJson('status.json', {});
status.matches ||= {};
const fx = readJson('data/fixtures-status.json', {});

// جمع‌آوری مسابقات
const channels = loadChannels();
const merged = new Map();
const files = fs.existsSync('data') ? fs.readdirSync('data').filter(f => /^auto-.*\.json$/.test(f)) : [];
for (const f of files) for (const m of readJson('data/' + f, [])) if (m && m.id) merged.set(String(m.id), m);
for (const m of readJson('manual.json', [])) if (m && m.id) merged.set(String(m.id), m);

const matches = [];
for (const m of merged.values()) {
  if (m.skip || !m.title || !m.kickoff) continue;
  const type = TYPES.includes(m.type) ? m.type : 'football';
  if (!m.allowIran && isIranDomestic(m)) continue;

  const always = ALWAYS_CHANNELS[type] || [];
  const own = Array.isArray(m.channels) ? m.channels : (m.channel ? [m.channel] : []);
  const refs = [...own, ...always];

  const cands = [];
  const seen = new Set();
  for (const ref of refs) {
    const ch = resolveChannel(ref, channels);
    if (!ch || seen.has(ch.key)) continue;
    seen.add(ch.key);
    cands.push({ ref, name: ch.name, fa: always.includes(ref) });
  }
  if (!cands.length) continue;

  const probs = BROADCAST[m.league] || {};
  for (const c of cands) c.p = probs[c.ref] != null ? probs[c.ref] : DEFAULT_PROB;
  if (m.recommend) { const rc = cands.find(c => c.ref === m.recommend); if (rc) rc.p = 1; }
  cands.sort((a, b) => b.p - a.p);                   
  const rec = cands[0] && cands[0].p >= RECOMMEND_MIN ? cands[0].name : '';
  const fa = cands.some(c => c.fa);

  const st = m.apiId ? status.matches[m.apiId] : null;
  let start = new Date(m.kickoff).getTime();
  if (st && st.date) { const s2 = new Date(st.date).getTime(); if (Number.isFinite(s2)) start = s2; }
  if (!Number.isFinite(start)) continue;

  const dur = Number(m.durationMin) || DEFAULT_DURATION[type];
  matches.push({
    id: safeId(m.id), apiId: m.apiId, type, comp: m.comp || '', title: m.title, cands, rec, fa,
    start, end: start + dur * 60000, st: st ? st.short : '', caption: m.caption
  });
}
matches.sort((a, b) => a.start - b.start);

writeJson('live.json', matches.filter(m => m.end > now - 6 * 3600000 && m.start < now + 9 * 86400000).map(m => ({
  id: m.id, title: m.title, comp: m.comp, type: m.type, channels: m.cands.map(c => c.ref), start: m.start, end: m.end + LINK_GRACE_MIN * 60000
})));

// لیست هفتگی
const kabul = new Date(now + KABUL_OFFSET_MS);
const sinceSat = (kabul.getUTCDay() + 1) % 7;
const weekKey = new Date(kabul.getTime() - sinceSat * 86400000).toISOString().slice(0, 10);

if (FORCE_WEEKLY || (kabul.getUTCHours() >= WEEKLY_HOUR && state.weekly !== weekKey)) {
  const upcoming = matches.filter(m => m.start > now && m.start < now + 7 * 86400000 && !CANCELLED.has(m.st));
  if (upcoming.length) {
    const chunks = []; let cur = '📅 برنامه‌ی مسابقات این هفته (به وقت کابل)\n'; let lastDay = '';
    for (const m of upcoming) {
      let block = ''; const day = fmtDay(m.start);
      if (day !== lastDay) { block += `\n🗓 ${day}\n`; lastDay = day; }
      block += `⏰ ${fmtTime(m.start)} | ${TYPE_ICON[m.type]} ${m.title}${m.comp ? ' — ' + m.comp : ''}\n`;
      if (m.rec) block += `⭐ شبکه‌ی پیشنهادی: ${m.rec}\n`;
      if ((cur + block).length > 3800) { chunks.push(cur); cur = ''; }
      cur += block;
    }
    cur += '\n🔔 سر ساعت هر مسابقه، پست پخش زنده همراه با دکمه‌ی شبکه‌ها ارسال می‌شود.';
    chunks.push(cur);
    try { for (const c of chunks) await tg('sendMessage', { chat_id: CHAT, text: c }); state.weekly = weekKey; } catch (e) { await report('weekly', e); }
  }
}

// قالب متن
const head = m => (m.comp ? `🏆 ${m.comp}\n` : '') + `${TYPE_ICON[m.type]} ${m.title}\n`;
const scoreOf = st => st && st.hs != null && st.as != null && (LIVE.has(st.short) || FINISHED.has(st.short)) ? `${st.hs} - ${st.as}` : '';

function liveText(p, st, m) {
  const sc = scoreOf(st);
  const clock = st && st.clock && LIVE.has(st.short) ? ` (${st.clock})` : '';
  
  let baseText = '🔴 پخش زنده\n\n';
  
  // اگر جیمینای کپشن داده باشد از آن استفاده کن، وگرنه متن پیش‌فرض
  if (m && m.caption) {
    baseText += m.caption + '\n';
  } else {
    baseText += p.head + `⏰ ${p.time} (به وقت کابل)\n`;
  }

  if (sc) baseText += `📊 نتیجه: ${sc}${clock}\n`;
  baseText += '\n📲 برای تماشا روی دکمه‌های شبکه‌ها کلیک کنید (ترجیحاً با VLC باز کنید).';
  return baseText;
}

function endedText(p, st) {
  const sc = scoreOf(st);
  return '⏹ مسابقه تمام شد\n\n' + p.head + (sc ? `🏁 نتیجه‌ی نهایی: ${sc}\n` : '') + '\nپخش این مسابقه به پایان رسید.';
}

const cancelledText = p => '⚠️ مسابقه لغو شد\n\n' + p.head;

// ارسال پست
for (const m of matches) {
  if (state.posts[m.id] || FINISHED.has(m.st) || CANCELLED.has(m.st)) continue;
  if (now < m.start - LEAD_MIN * 60000 || now > m.end) continue;

  const parts = { head: head(m), time: fmtTime(m.start), rec: m.rec, fa: m.fa };
  
  // دکمه‌های مینی‌اپ
  const keyboard = m.cands.map((c, i) => [{
    text: (m.rec && i === 0 ? '⭐ ' : (c.fa ? '🎙 ' : '▶️ ')) + c.name,
    url: `https://t.me/${BOT_USER}/${APP}?startapp=${m.id}__c${i}`
  }]);

  const st0 = m.apiId ? status.matches[m.apiId] : null;
  const text = liveText(parts, st0, m);

  try {
    const sent = await tg('sendMessage', { chat_id: CHAT, text, reply_markup: { inline_keyboard: keyboard } });
    state.posts[m.id] = { message_id: sent.message_id, apiId: m.apiId, end: m.end, ended: false, tries: 0, head: parts.head, time: parts.time, rec: parts.rec, fa: parts.fa, keyboard, lastText: text };
    state.lastError = '';
  } catch (e) { await report('post ' + m.id, e); }
}

// آپدیت زنده
for (const [id, p] of Object.entries(state.posts)) {
  if (p.ended || !p.apiId) continue;
  const st = status.matches[p.apiId];
  if (!st || !LIVE.has(st.short)) continue;
  const originalMatch = matches.find(m => m.id === id);
  const text = liveText(p, st, originalMatch);
  if (text === p.lastText) continue;
  try {
    await tg('editMessageText', { chat_id: CHAT, message_id: p.message_id, text, reply_markup: { inline_keyboard: p.keyboard } });
    p.lastText = text;
  } catch (e) { if (/message is not modified/i.test(e.desc || '')) p.lastText = text; }
}

// پایان بازی
for (const [id, p] of Object.entries(state.posts)) {
  if (p.ended) continue;
  const st = p.apiId ? status.matches[p.apiId] : null;
  const finished = st && FINISHED.has(st.short);
  const cancelled = st && CANCELLED.has(st.short);
  if (!(now >= p.end || finished || cancelled)) continue;
  try {
    await tg('editMessageText', { chat_id: CHAT, message_id: p.message_id, text: cancelled ? cancelledText(p) : endedText(p, st), reply_markup: { inline_keyboard: [] } });
    p.ended = true;
  } catch (e) { p.ended = true; }
}

writeJson('state.json', state);
