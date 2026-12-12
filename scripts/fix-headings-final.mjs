import fs from 'fs';

const postsDir = 'src/content/posts';

// Fix znakomstvo-s-pchyolami.md - more aggressive
{
  const f = 'znakomstvo-s-pchyolami.md';
  const path = postsDir + '/' + f;
  let raw = fs.readFileSync(path, 'utf8');
  const fmEnd = raw.indexOf('\n---', 4);
  const fmFull = raw.slice(0, fmEnd + 4);
  const body = raw.slice(fmEnd + 4);

  // More aggressive fix:
  // 1. Remove empty h1
  // 2. Convert h1 -> h2
  // 3. Convert h6 -> h3
  // 4. Convert h5 -> h3
  // 4. Convert h4 -> h2

  let newBody = body
    .replace(/<h1>\s*<\/h1>/gi, '')
    .replace(/<h1>([\s\S]*?)<\/h1>/gi, '<h2>$1</h2>')
    .replace(/<h6>([\s\S]*?)<\/h6>/gi, '<h3>$1</h3>')
    .replace(/<h5>([\s\S]*?)<\/h5>/gi, '<h3>$1</h3>')
    .replace(/<h4>([\s\S]*?)<\/h4>/gi, '<h2>$1</h2>');

  // Also handle empty h1 that might have been created
  newBody = newBody.replace(/<h2>\s*<\/h2>/gi, '');

  const newRaw = fmFull + newBody;
  fs.writeFileSync(path, newRaw, 'utf8');
  console.log('Fixed (pass 2):', f);
}

console.log('Done');