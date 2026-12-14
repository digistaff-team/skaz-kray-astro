import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const token = process.env.SKAZKRAY_BOT_TOKEN;

// Проверенная рабочая ссылка: диплинк открывает /sovet/povestka
// (вход по initData теперь возвращает пользователя на цель диплинка).
const WORKING_LINK = 'https://t.me/SkazKray_bot/sovet?startapp=L3NvdmV0L3BvdmVzdGth';
const LABEL = 'Повестка встречи в приложении';

const rows = await db.botOutbox.findMany({
  where: { type: 'meeting_notify', sentAt: { gte: new Date('2026-12-14T00:00:00.000Z') } },
  orderBy: { sentAt: 'asc' },
});
console.log('meeting_notify сегодня:', rows.length);

let ok = 0, skipped = 0, failed = 0;
for (const r of rows) {
  const oldText = r.payload && r.payload.text;
  if (!oldText) { skipped++; continue; }

  // Перестраиваем последнюю строку-ссылку как гиперссылку с рабочим диплинком.
  const lines = oldText.split('\n');
  let replaced = false;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    const isLinkLine = line.startsWith('<a ') || /^https:\/\/t\.me\/SkazKray_bot/.test(line);
    if (isLinkLine) {
      lines[i] = `<a href="${WORKING_LINK}">${LABEL}</a>`;
      replaced = true;
      break;
    }
  }
  if (!replaced) { skipped++; console.log('SKIP (нет строки-ссылки)', r.chatId, r.messageId); continue; }

  // build the new text: невидимое отличие (zero-width space) не нужно —
  // текст уже изменён заменой строки-ссылки.
  const newText = lines.join('\n');

  const res = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: String(r.chatId),
      message_id: Number(r.messageId),
      text: newText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await res.json().catch(() => null);
  if (j && j.ok) {
    ok++;
    console.log('OK', r.chatId, r.messageId);
  } else {
    // "message is not modified" — уже правильная ссылка, считаем успехом.
    if (j && String(j.description || '').includes('message is not modified')) {
      ok++;
      console.log('ALREADY OK', r.chatId, r.messageId);
    } else {
      failed++;
      console.log('FAIL', r.chatId, r.messageId, JSON.stringify(j));
    }
  }
}

await db.$disconnect();
console.log('Готово: ok=' + ok + ' skipped=' + skipped + ' failed=' + failed);