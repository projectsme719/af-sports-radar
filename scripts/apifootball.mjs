const KEY = process.env.APIFOOTBALL_KEY;

// remaining = سهمیه‌ی باقی‌مانده‌ی روزانه (از هدر پاسخ؛ اگر هدر نبود null)
export async function apiGet(path, query = {}) {
  if (!KEY) throw new Error('APIFOOTBALL_KEY is not set');
  const url = new URL('https://v3.football.api-sports.io/' + path);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));

  const r = await fetch(url, { headers: { 'x-apisports-key': KEY } });
  const remainingHeader = r.headers.get('x-ratelimit-requests-remaining');
  if (!r.ok) throw new Error('HTTP ' + r.status);

  const j = await r.json();
  const errs = j.errors ? (Array.isArray(j.errors) ? j.errors : Object.values(j.errors)) : [];
  if (errs.length) throw new Error(errs.join('; '));

  return {
    response: j.response || [],
    remaining: remainingHeader == null ? null : Number(remainingHeader)
  };
}
