import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const member = await db.councilMember.findFirst({ where: { status: 'active' }, select: { id: true, email: true, role: true } });
await db.$disconnect();
const token = jwt.sign({ kind: 'council', memberId: member.id, email: member.email, role: member.role }, process.env.JWT_SECRET, { expiresIn: '10m' });

async function probe(label, url, headers) {
  const r = await fetch(url, { headers, redirect: 'manual' });
  const text = await r.text();
  console.log(label, '->', r.status, text.slice(0, 120).replace(/\n/g, ' '));
  console.log('   location:', r.headers.get('location'), '| server:', r.headers.get('server'), '| x-vercel-id:', r.headers.get('x-vercel-id'));
}

await probe('skaz Bearer      ', 'https://skaz-kray.ru/api/council/agenda', { Authorization: 'Bearer ' + token });
await probe('skaz Cookie      ', 'https://skaz-kray.ru/api/council/agenda', { Cookie: 'council_token=' + token });
await probe('skaz Cookie+other', 'https://skaz-kray.ru/api/council/agenda', { Cookie: 'foo=bar; council_token=' + token + '; x=1' });
await probe('direct Bearer    ', 'https://residents-v2.vercel.app/api/council/agenda', { Authorization: 'Bearer ' + token });
await probe('skaz /me Bearer  ', 'https://skaz-kray.ru/api/council/me', { Authorization: 'Bearer ' + token });
await probe('skaz tg/me noauth', 'https://skaz-kray.ru/api/council/tg/me', {});
await probe('skaz health      ', 'https://skaz-kray.ru/api/health', {});
