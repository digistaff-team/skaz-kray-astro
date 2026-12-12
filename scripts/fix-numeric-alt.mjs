import fs from 'fs';

const postsDir = 'src/content/posts';
const files = fs.readdirSync(postsDir).filter(f => f.endsWith('.md'));

let totalFixed = 0;

for (const f of files) {
  const raw = fs.readFileSync(postsDir + '/' + f, 'utf8');
  const fmEnd = raw.indexOf('\n---', 4);
  const fmFull = raw.slice(0, fmEnd + 4);
  const body = raw.slice(fmEnd + 4);
  
  // Fix numeric alt attributes (alt="1", alt="2", etc.)
  let newBody = body.replace(/<img([^>]+)alt=["'](\d+)["']/gi, (match, beforeAlt, num) => {
    // Extract src for filename-based alt
    const srcMatch = match.match(/src=["']([^'"]+)["']/i);
    const src = srcMatch ? srcMatch[1] : '';
    const filename = src ? src.split('/').pop().split('?')[0].split('#')[0] : '';
    const fallbackAlt = filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '').replace(/[-_]/g, ' ') || `Изображение ${num}`;
    
    totalFixed++;
    return match.replace(/alt=["']\d+["']/i, `alt="${fallbackAlt.replace(/"/g, '\\"')}"`);
  });
  
  // Also fix alt="110" etc. (3-digit numbers)
  newBody = newBody.replace(/<img([^>]+)alt=["'](\d{3,})["']/gi, (match, beforeAlt, num) => {
    const srcMatch = match.match(/src=["']([^'"]+)["']/i);
    const src = srcMatch ? srcMatch[1] : '';
    const filename = src ? src.split('/').pop().split('?')[0].split('#')[0] : '';
    const fallbackAlt = filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '').replace(/[-_]/g, ' ') || `Изображение ${num}`;
    
    totalFixed++;
    return match.replace(/alt=["']\d+["']/i, `alt="${fallbackAlt.replace(/"/g, '\\"')}"`);
  });
  
  if (newBody !== body) {
    const newRaw = fmFull + newBody;
    fs.writeFileSync(postsDir + '/' + f, newRaw, 'utf8');
    console.log(`Fixed numeric alts in ${f}`);
  }
}

console.log(`Total numeric alts fixed: ${totalFixed}`);