import fs from 'fs';

const postsDir = 'src/content/posts';

const noindexFiles = [
  'priglashaem-na-prazdnik-cvetushhie-sady-4-5-maya-2013-goda.md',
  'priglashaem-na-prazdnik-yablochnyj-spas-24-avgusta-2013-goda.md',
  'u-skazochnogo-kraya-poyavilsya-svoj-sajt.md'
];

for (const file of noindexFiles) {
  const path = postsDir + '/' + file;
  let raw = fs.readFileSync(path, 'utf8');
  
  // Find frontmatter end and insert noindex before closing ---
  const fmEnd = raw.indexOf('\n---', 4);
  if (fmEnd === -1) {
    console.log('No fmEnd:', file);
    continue;
  }
  
  const beforeFm = raw.slice(0, fmEnd);
  const afterFm = raw.slice(fmEnd);
  
  // Insert noindex: true before the closing ---
  const newRaw = beforeFm + '\nnoindex: true' + afterFm;
  
  if (newRaw !== raw) {
    fs.writeFileSync(path, newRaw, 'utf8');
    console.log('Added noindex:', file);
  } else {
    console.log('NOT updated:', file);
  }
}
console.log('Done');