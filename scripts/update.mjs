import fs from 'node:fs';

const SRC = 'https://iptv-org.github.io/iptv/categories/sports.m3u';
const MAX_PER_CAT = 12;

const CATS = {
  football: { title: '⚽ فوتبال', keywords: ['football', 'soccer', 'futbol', 'fútbol', 'calcio'] },
  futsal:   { title: '🏟 فوتسال', keywords: ['futsal'] },
  fight:    { title: '🥊 رزمی',   keywords: ['fight', 'mma', 'boxing', 'wrestling', 'martial', 'combat', 'karate', 'judo'] }
};

// کانال‌های ثابت: تست نمی‌شوند، چون سرور GitHub در آمریکاست
// و استریم‌های ایرانی را اشتباهاً «مرده» تشخیص می‌دهد
const PINNED = [
  { name: 'IRIB Varzesh (ایران)', url: 'https://ncdn.telewebion.ir/varzesh/live/playlist.m3u8' },
  { name: 'Varzish TV', url: 'https://af.ayas.ir/hls2/varzeshtv.m3u8' },
  { name: 'Persian Sport', url: 'http://cp11.adabmedia.com/hls2/persiana.m3u8' },
  { name: 'IRTV 3 (صدا و سیما)', url: 'https://ncdn.telewebion.ir/tv3/live/playlist.m3u8' },
  { name: 'Türkmen Sporty', url: 'https://alpha.tv.online.tm/hls/ch004.m3u8' },
  { name: 'beIN Sports 1 (Xtra)', url: 'https://amg01334-beinsportsllc-beinxtraesp-localnow-aekzc.amagi.tv/playlistR1080p.m3u8' },
  { name: 'beIN Sports (اسپانیایی)', url: 'https://dc1644a9jazgj.cloudfront.net/beIN_Sports_Xtra_Espanol.m3u8' }
];

async function alive(url) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    clearTimeout(t);
    if (!r.ok) return false;
    const txt = (await r.text()).slice(0, 3000);
    return txt.includes('#EXTM3U');
  } catch {
    return false;
  }
}

function parse(text) {
  const lines = text.split(/\r?\n/);
  const items = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('#EXTINF')) continue;
    const name = lines[i].split(',').pop().trim();
    let j = i + 1;
    while (j < lines.length && (lines[j].startsWith('#') || !lines[j].trim())) j++;
    const url = (lines[j] || '').trim();
    if (!name || !url.startsWith('https://')) continue;      // فقط https
    if (/geo-blocked/i.test(name)) continue;
    let host = '';
    try { host = new URL(url).hostname; } catch { continue; }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) continue;          // آدرس IP خام را رد کن
    items.push({ name: name.replace(/\s*\(.*?\)\s*/g, ' ').trim(), url });
  }
  return items;
}

const res = await fetch(SRC);
if (!res.ok) {
  console.log('source unavailable, keeping old file');
  process.exit(0);
}
const all = parse(await res.text());
if (!all.length) {
  console.log('no items, keeping old file');
  process.exit(0);
}

const categories = [{ id: 'main', title: '📺 شبکه‌های اصلی', channels: PINNED }];

for (const [id, cat] of Object.entries(CATS)) {
  const cands = all.filter(c => cat.keywords.some(k => c.name.toLowerCase().includes(k)));
  const unique = [...new Map(cands.map(c => [c.url, c])).values()];
  const good = [];
  for (let i = 0; i < unique.length && good.length < MAX_PER_CAT; i += 10) {
    const batch = unique.slice(i, i + 10);
    const ok = await Promise.all(batch.map(c => alive(c.url)));
    batch.forEach((c, k) => {
      if (ok[k] && good.length < MAX_PER_CAT) good.push(c);
    });
  }
  categories.push({ id, title: cat.title, channels: good });
}

fs.writeFileSync(
  'channels.json',
  JSON.stringify({ updated: new Date().toISOString(), categories }, null, 2)
);
console.log('done', categories.map(c => `${c.id}:${c.channels.length}`).join(' '));
