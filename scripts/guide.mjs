import { GUIDE } from './config.mjs';

const TOKEN = process.env.BOT_TOKEN;
const CHAT = process.env.CHANNEL_ID;
if (!TOKEN || !CHAT) { console.error('Missing BOT_TOKEN / CHANNEL_ID'); process.exit(1); }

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

const sent = await tg('sendMessage', {
  chat_id: CHAT,
  text: GUIDE.text,
  reply_markup: { inline_keyboard: GUIDE.buttons },
  disable_web_page_preview: true
});
console.log('guide sent, message_id =', sent.message_id);

try {
  await tg('pinChatMessage', { chat_id: CHAT, message_id: sent.message_id, disable_notification: true });
  console.log('pinned');
} catch (e) {
  console.log('could not pin (give the bot "pin messages" permission):', e.message);
}
