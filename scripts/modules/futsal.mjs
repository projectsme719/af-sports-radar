import { readJson, safeId } from '../lib.mjs';
import { FUTSAL } from '../config.mjs';

// فعلاً فقط از data/futsal.json می‌خواند. بعداً می‌توان منبع خودکار اضافه کرد.
export default async function run() {
  const items = readJson('data/futsal.json', []);
  return items
    .filter(m => m && m.id && m.title && m.kickoff)
    .map(m => ({
      id: 'fs_' + safeId(m.id),
      type: 'futsal',
      comp: m.comp || '',
      title: m.title,
      kickoff: m.kickoff,
      durationMin: Number(m.durationMin) || FUTSAL.durationMin,
      channels: Array.isArray(m.channels) && m.channels.length ? m.channels : FUTSAL.channels
    }));
}
