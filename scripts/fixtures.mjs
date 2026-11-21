import fs from 'node:fs';
import { writeJson } from './lib.mjs';
import football from './modules/football.mjs';
import futsal from './modules/futsal.mjs';
import fight from './modules/fight.mjs';

// برای افزودن ورزش جدید: ماژول بسازید و اینجا اضافه کنید
const MODULES = { football, futsal, fight };

fs.mkdirSync('data', { recursive: true });
const errors = {};

for (const [name, run] of Object.entries(MODULES)) {
  try {
    const items = await run();
    writeJson(`data/auto-${name}.json`, items);
    console.log(name, 'saved', items.length);
  } catch (e) {
    errors[name] = e.message;           // فایل قبلی همان ماژول دست‌نخورده می‌ماند
    console.log(name, 'failed:', e.message);
  }
}

writeJson('data/fixtures-status.json', { updated: new Date().toISOString(), errors });
