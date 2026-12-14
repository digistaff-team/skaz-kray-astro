import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { TelegramBot } from '../residents-v2/dist/lib/telegramBot.js';

const db = new PrismaClient();
const token = process.env.SKAZKRAY_BOT_TOKEN;

// Правильный base64url для '/sovet/povestka'
const base = 'https://t.me/SkazKray_bot/sovet';
const b64 = Buffer.from('/sovet/povestka', 'utf8').toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const link = base + '?startapp=' + b64;
console.log('Link:', link);

const rows = await db.botOutbox.findMany({
  where: { type: 'meeting_notify', sentAt: { gte: new Date('2026-12-14T00:00:00.000Z') } },
  orderBy: { sentAt: 'asc' },
});

let ok = 0, failed = 0;
for (const r of rows) {
  const oldText = r.payload && r.payload.text;
  if (!oldText) continue;
  // Сохраняем структуру сообщения: заменяем только ссылку
  const newText = oldText.replace(
    /<a href="https:\/\/t\.me\/SkazKray_bot\/sovet\?startapp=[^"]*">Повестка встречи в приложении<\/a>/g,
    `<a href="${link}">Повестка встречи в приложении</a>`
  );
  const result = await TelegramBot.editMessageTextPlain(
    token,
    String(r.chatId),
    Number(r.messageId),
    newText,
    'HTML'
  );
  if (result.ok) {
    ok++;
    console.log('OK', r.chatId, r.messageId);
  } else {
    failed++;
    console.log('FAIL', r.chatId, r.messageId, result.error);
  }
}

await db.$disconnect();
console.log('Done: ok=' + ok + ' failed=' + failed);