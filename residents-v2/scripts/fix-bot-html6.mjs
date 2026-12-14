import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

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
  // Невидимое отличие: добавляем zero-width space в конце, чтобы Telegram
  // не считал сообщение неизменённым, и применяем parse_mode: HTML
  const newText = oldText + '\u200B';
  const res = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: String(r.chatId),
      message_id: Number(r.messageId),
      text: newText,
      parse_mode: 'HTML',
    }),
  });
  const j = await res.json().catch(() => null);
  if (j && j.ok) {
    ok++;
    console.log('OK', r.chatId, r.messageId);
  } else {
    failed++;
    console.log('FAIL', r.chatId, r.messageId, JSON.stringify(j));
  }
}

await db.$disconnect();
console.log('Done: ok=' + ok + ' failed=' + failed);