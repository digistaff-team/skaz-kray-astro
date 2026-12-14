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
  // Сохраняем структуру: заменяем только href с правильной ссылкой
  const newText = oldText.replace(
    /<a href="[^"]*">Повестка встречи в приложении<\/a>/g,
    `<a href="${link}">Повестка встречи в приложении</a>`
  );
  // Используем editMessageText с parse_mode HTML, чтобы разметка отобразилась как ссылка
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