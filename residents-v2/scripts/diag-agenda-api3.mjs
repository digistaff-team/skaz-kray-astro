import 'dotenv/config';
import jwt from 'jsonwebtoken';

const token = jwt.sign({ kind: 'council', memberId: 999999, email: 'probe@example.com', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '10m' });

async function probe(label, url, headers) {
  try {
    const r = await fetch(url, { headers, redirect: 'manual' });
    const text = await r.text();
    console.log(label, '->', r.status, text.slice(0, 140).replace(/\n/g, ' '));
    console.log('   location:', r.headers.get('location'), '| server:', r.headers.get('server'), '| x-vercel-id:', r.headers.get('x-vercel-id'));
  } catch (e) {
    console.log(label, 'ERROR', String(e.cause?.message || e.message));
  }
}

await probe('skaz Bearer      ', 'https://skaz-kray.ru/api/council/agenda', { Authorization: 'Bearer ' + token });
await probe('skaz Cookie      ', 'https://skaz-kray.ru/api/council/agenda', { Cookie: 'council_token=' + token });
await probe('skaz Cookie+other', 'https://skaz-kray.ru/api/council/agenda', { Cookie: 'foo=bar; council_token=' + token + '; x=1' });
await probe('direct Bearer    ', 'https://residents-v2.vercel.app/api/council/agenda', { Authorization: 'Bearer ' + token });
await probe('direct Cookie    ', 'https://residents-v2.vercel.app/api/council/agenda', { Cookie: 'council_token=' + token });
await probe('skaz /me Bearer  ', 'https://skaz-kray.ru/api/council/me', { Authorization: 'Bearer ' + token });
await probe('skaz health      ', 'https://skaz-kray.ru/api/health', {});
