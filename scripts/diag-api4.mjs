import 'dotenv/config';
import { esc } from './src/lib/sovet.js';

// Same probe as before but now using the fixed api() from the built site
const token = 'eyJhbGciOiJFZERTQSJ9.eyJraWQiOiI4MTQxOTg5MTkxNzQ4OTk4Iiwia2V5IjoiYWJjIn0.cGmxXy6PK6vNdv9LHB3JivQZbgs.5dJcHr'; // dummy will reject

async function probe(label, url) {
  const r = await fetch(url, { 
    headers: { Cookie: 'council_token=' + token, 'Content-Type': 'application/json' },
    credentials: 'omit' 
  });
  const text = await r.text();
  console.log(label, '->', r.status, text.slice(0, 120).replace(/\n/g, ' '));
}

await probe('skaz agenda   ', 'https://skaz-kray.ru/api/council/agenda');
await probe('skaz /me      ', 'https://skaz-kray.ru/api/council/me');
await probe('skaz health   ', 'https://skaz-kray.ru/api/health');
