const KEY = process.env.GEMINI_API_KEY;

const SYSTEM = `You are a sports news editor for a Telegram channel whose audience reads Dari Persian (Afghanistan).
Rewrite each English sports headline as a short, vivid caption in natural, fluent Dari Persian, written in Persian script.
Rules:
- Keep each caption under {max} characters.
- Use at most two fitting emojis. No hashtags, no links, no quotation marks around the whole caption.
- Do NOT add any fact that is not in the headline. Keep scores and numbers exactly as given.
- Write well-known player and team names in Persian script; if unsure, keep the Latin spelling.
Input is a JSON array of objects {"topic","headline"}.
Output ONLY a JSON array of strings, in the same order and with the same length as the input.`;

function extractJson(text) {
  const t = String(text).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(t);
}

// items: [{ topic, headline }]  →  { texts: string[], model }
export async function translateHeadlines(items, cfg) {
  if (!KEY) throw new Error('GEMINI_API_KEY is not set');
  const payload = JSON.stringify(items);
  let lastErr = 'no model tried';

  for (const model of cfg.models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM.replace('{max}', String(cfg.maxChars)) }] },
          contents: [{ role: 'user', parts: [{ text: payload }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 1024, responseMimeType: 'application/json' }
        })
      });

      if (!r.ok) {
        let msg = '';
        try { msg = (await r.json()).error.message || ''; } catch {}
        lastErr = `${model}: HTTP ${r.status} ${msg}`.slice(0, 200);
        continue;                                   // مدل بعدی (هر مدل سهمیه‌ی جدا دارد)
      }

      const j = await r.json();
      const text = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [])
        .map(p => p.text || '').join('');
      const arr = extractJson(text);
      if (!Array.isArray(arr) || arr.length !== items.length || arr.some(x => typeof x !== 'string')) {
        lastErr = `${model}: unexpected response format`;
        continue;
      }
      return { texts: arr, model };
    } catch (e) {
      lastErr = `${model}: ${e.message}`.slice(0, 200);
    }
  }
  throw new Error(lastErr);
}
