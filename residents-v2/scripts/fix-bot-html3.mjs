import { PrismaClient } from '@prisma/client';
import { TelegramBot } from '../dist/lib/telegramBot.js';

const db = new PrismaClient();
const token = process.env.SKAZKRAY_BOT_TOKEN;

const link = 'https://t.me/SkazKray_bot/sovet?startapp=L3NvdmV0L3BvdmVzdGth';

const rows = await db.botOutbox.findMany({
  where: { type: 'meeting_notify', sentAt: { gte: new Date('2026-12-14T00:00:00.000Z') } },
  orderBy: { sentAt: 'asc' },
});

let ok = 0, failed = 0;
for (const r of rows) {
  const oldText = r.payload && r.payload.text;
  if (!oldText) continue;
  const newText = `<a href="${link}">Повестка встречи в приложении</a>`;
  // Restore full message: replace the trailing link part with correct HTML
  const parts = oldText.split('\n\n');
  // The last part (or the <a> line) should be replaced
  // Find and rebuild: keep everything except the <a href> line, append new link
  let base = oldText;
  const replace = (m) => `<a href="${link}">Повестка встречи в приложении</a>`;
  newText = base.replace(/<a href="[^"]*">Повестка встречи в приложении<\/a>/g, replace);
  const result = await TelegramBot.editMessageText(token, String(r.chatId), Number(r.messageId), newText, 'HTML');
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