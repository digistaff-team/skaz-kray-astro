import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
try {
  const meeting = await db.councilMeeting.findUnique({ where: { id: 1 } });
  console.log('MEETING:', meeting ? {
    meetingDate: meeting.meetingDate,
    startsAt: meeting.startsAt?.toISOString(),
    place: meeting.place,
    dutyChair: meeting.dutyChair,
    dutySecretary: meeting.dutySecretary,
    notifiedFor: meeting.notifiedFor?.toISOString(),
  } : null);
  const items = await db.councilAgendaItem.findMany({ orderBy: [{ sort: 'asc' }, { id: 'asc' }] });
  console.log('AGENDA_COUNT:', items.length);
  for (const it of items) {
    console.log('ITEM:', JSON.stringify({ id: it.id, title: it.title, isFixed: it.isFixed, discussed: it.discussed, carriedOver: it.carriedOver, sort: it.sort, author: it.author }));
  }
  const members = await db.councilMember.findMany({ where: { status: 'active' }, select: { id: true, name: true, telegramId: true, role: true } });
  console.log('ACTIVE_MEMBERS:', members.length, 'WITH_TG:', members.filter(m => m.telegramId !== null).length);
} finally {
  await db.$disconnect();
}
