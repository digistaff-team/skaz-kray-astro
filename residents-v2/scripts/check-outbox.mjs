import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const rows = await db.botOutbox.findMany({
  where: { type: 'meeting_notify', sentAt: { gte: new Date('2026-12-14T00:00:00.000Z') } },
  orderBy: { sentAt: 'asc' },
});
for (const r of rows.slice(0, 3)) {
  console.log('chatId:', r.chatId, 'msgId:', r.messageId);
  console.log('text:', r.payload && r.payload.text);
  console.log('---');
}
await db.$disconnect();