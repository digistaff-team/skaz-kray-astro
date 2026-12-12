import fs from 'fs';

const f = 'src/content/posts/pozvolte-predstavitsya-znakomstvo.md';
const raw = fs.readFileSync(f, 'utf8');
const fmEnd = raw.indexOf('\n---', 4);
const fmFull = raw.slice(0, fmEnd + 4);
const body = raw.slice(fmEnd + 4);

// Fix all numeric alt attributes in this file
let newBody = body.replace(/alt=["'](\d+)["']/gi, (match, num) => {
  // Find the src for this img tag to get filename
  // We need to find the full img tag containing this alt
  const altIndex = body.indexOf(match);
  // Look backwards to find the start of the img tag
  let tagStart = body.lastIndexOf('<img', altIndex);
  if (tagStart === -1) tagStart = altIndex;
  const tagEnd = body.indexOf('>', altIndex);
  const imgTag = body.slice(tagStart, tagEnd + 1);
  
  // Extract src from this img tag
  const srcMatch = imgTag.match(/src=["']([^'"]+)["']/i);
  const src = srcMatch ? srcMatch[1] : '';
  const filename = src ? src.split('/').pop().split('?')[0].split('#')[0] : '';
  const fallbackAlt = filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '').replace(/[-_]/g, ' ') || `Фото ${num}`;
  
  return `alt="${fallbackAlt.replace(/"/g, '\\"')}"`;
});

if (newBody !== body) {
  const newRaw = fmFull + newBody;
  fs.writeFileSync('src/content/posts/pozvolte-predstavitsya-znakomstvo.md', newRaw, 'utf8');
  console.log('Fixed pozvolte-predstavitsya-znakomstvo.md');
  
  // Verify
  const raw2 = fs.readFileSync('src/content/posts/pozvolte-predstavitsya-znakomstvo.md', 'utf8');
  const fmEnd2 = raw2.indexOf('\n---', 4);
  const body2 = raw2.slice(raw2.indexOf('\n---', 4) + 4);
  const matches2 = [...body2.matchAll(/alt=["'](\d+)["']/gi)];
  console.log('Remaining numeric alts:', matches2.length);
} else {
  console.log('No change');
}