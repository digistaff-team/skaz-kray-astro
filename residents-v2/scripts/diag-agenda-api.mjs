import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const member = await db.councilMember.findFirst({ where: { status: 'active' }, select: { id: true, email: true, role: true, name: true } });
await db.$disconnect();
if (!member) { console.log('NO_MEMBER'); process.exit(0); }
const token = jwt.sign({ kind: 'council', memberId: member.id, email: member.email, role: member.role }, process.env.JWT_SECRET, { expiresIn: '10m' });
console.log('MEMBER:', member.name, 'role=', member.role);

for (const url of [
  'https://skaz-kray.ru/api/council/me',
  'https://skaz-kray.ru/api/council/agenda',
  'https://residents-v2.vercel.app/api/council/agenda',
]) {
  try {
    const r = await fetch(url, { headers: { Cookie: 'council_token=' + token } });
    const text = await r.text();
    let summary;
    try {
      const j = JSON.parse(text);
      summary = j.items ? `items=${j.items.length} titles=${j.items.map(i=>i.title).join(' | ')} meeting=${JSON.stringify(j.meeting)} isEditor=${j.isEditor}` : JSON.stringify(j).slice(0, 400);
    } catch { summary = text.slice(0, 300); }
    console.log('GET', url, '->', r.status, summary);
    const sc = r.headers.get('set-cookie');
    if (sc) console.log('  set-cookie:', sc.slice(0, 200));
  } catch (e) {
    console.log('GET', url, 'ERROR', String(e.cause?.message || e.message));
  }
}
