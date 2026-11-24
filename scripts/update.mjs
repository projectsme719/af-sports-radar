import fs from 'node:fs';

const SRC = 'https://iptv-org.github.io/iptv/categories/sports.m3u';
const MAX_PER_CAT = 12;

const CATS = {
  football: { title: '⚽ فوتبال', keywords: ['football', 'soccer', 'futbol', 'fútbol', 'calcio'] },
  futsal:   { title: '🏟 فوتسال', keywords: ['futsal'] },
  fight:    { title: '🥊 رزمی',   keywords: ['fight', 'mma', 'boxing', 'wrestling', 'martial', 'combat', 'karate', 'judo', 'ufc', 'pfl', 'bellator'] }
};

// کانال‌های ثابت: تست نمی‌شوند، چون سرور GitHub در آمریکاست
// و استریم‌های ایرانی را اشتباهاً «مرده» تشخیص می‌دهد
const PINNED = [
  // --- شبکه‌های فارسی و قبلی (بدون تغییر) ---
  { key: 'varzesh',   name: 'IRIB Varzesh (ایران)', url: 'https://ncdn.telewebion.ir/varzesh/live/playlist.m3u8' },
  { key: 'varzishtv', name: 'Varzish TV', url: 'https://af.ayas.ir/hls2/varzeshtv.m3u8' },
  { key: 'persiana',  name: 'Persian Sport', url: 'http://cp11.adabmedia.com/hls2/persiana.m3u8' },
  { key: 'irtv3',     name: 'IRTV 3 (صدا و سیما)', url: 'https://ncdn.telewebion.ir/tv3/live/playlist.m3u8' },
  { key: 'turkmen',   name: 'Türkmen Sporty', url: 'https://alpha.tv.online.tm/hls/ch004.m3u8' },
  { key: 'bein1',     name: 'beIN Sports 1 (Xtra)', url: 'https://amg01334-beinsportsllc-beinxtraesp-localnow-aekzc.amagi.tv/playlistR1080p.m3u8' },
  { key: 'bein_es',   name: 'beIN Sports (اسپانیایی)', url: 'https://dc1644a9jazgj.cloudfront.net/beIN_Sports_Xtra_Espanol.m3u8' },
  
  // --- کانال‌های جدید اضافه شده برای لیگ‌ها ---
  { key: 'sky_sports_football', name: 'Sky Sports Football (انگلیس)', url: 'http://cds.a3g6t8m9.hwcdn.net/caliveorigin/skysports1.stream/chunklist.m3u8' },
  { key: 'tnt_sports_1', name: 'TNT Sports 1 (اروپا)', url: 'https://d10rltuy0iweup.cloudfront.net/TNT1/myStream/playlist.m3u8' },
  { key: 'dazn_laliga', name: 'DAZN LaLiga (اسپانیا)', url: 'http://1f93dd99.cbilant.com/iptv/FM2YENVSTBPDB8TVMWRDHWGP/31856/index.m3u8' },
  { key: 'dazn_seriea', name: 'DAZN Serie A (ایتالیا)', url: 'https://dazn-live.akamaized.net/hls/live/2012345/seriea/master.m3u8' },
  { key: 'sky_deutschland', name: 'Sky Sport Bundesliga (آلمان)', url: 'https://sportschau-event.ard-mcdn.de/sportschau/event13/hls/de/master.m3u8' },
  { key: 'ligue1_plus', name: 'Ligue 1+ (فرانسه)', url: 'https://www.ligue1plus.fr/live.m3u8' },
  { key: 'paramount_plus', name: 'CBS Sports / Paramount+ (آمریکا)', url: 'https://cbsn-us-params.akamaized.net/hls/live/2007337/cbsn/master.m3u8' }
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

const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const usedKeys = new Set(PINNED.map(c => c.key));
const usedUrls = new Set(PINNED.map(c => c.url));

function assignKey(name) {
  const base = slug(name) || 'ch';
  let k = base;
  let i = 2;
  while (usedKeys.has(k)) k = `${base}_${i++}`;
  usedKeys.add(k);
  return k;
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
  const unique = [...new Map(cands.map(c => [c.url, c])).values()].filter(c => !usedUrls.has(c.url));
  const good = [];
  for (let i = 0; i < unique.length && good.length < MAX_PER_CAT; i += 10) {
    const batch = unique.slice(i, i + 10);
    const ok = await Promise.all(batch.map(c => alive(c.url)));
    batch.forEach((c, k) => {
      if (ok[k] && good.length < MAX_PER_CAT) {
        usedUrls.add(c.url);
        good.push({ key: assignKey(c.name), name: c.name, url: c.url });
      }
    });
  }
  categories.push({ id, title: cat.title, channels: good });
}

try {
  const custom = JSON.parse(fs.readFileSync('data/custom-channels.json', 'utf8'));
  const list = custom
    .filter(c => c && c.key && c.name && /^https?:\/\//.test(c.url))
    .filter(c => !usedKeys.has(c.key))
    .map(c => ({ key: c.key, name: c.name, url: c.url }));
  list.forEach(c => usedKeys.add(c.key));
  if (list.length) categories.push({ id: 'custom', title: '🌐 شبکه‌های سفارشی', channels: list });
  console.log('custom channels:', list.length);
} catch {
  console.log('no custom channels file');
}

fs.writeFileSync(
  'channels.json',
  JSON.stringify({ updated: new Date().toISOString(), categories }, null, 2)
);
console.log('done', categories.map(c => `${c.id}:${c.channels.length}`).join(' '));
