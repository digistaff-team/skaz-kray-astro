import fs from 'fs';

const postsDir = 'src/content/posts';

// Historical announcements (2013-2015) to noindex
const noindexFiles = [
  'priglashaem-na-prazdnik-cvetushhie-sady-4-5-maya-2013-goda.md',
  'priglashaem-na-prazdnik-yablochnyj-spas-24-avgusta-2013-goda.md',
  'u-skazochnogo-kraya-poyavilsya-svoj-sajt.md'
];

for (const file of noindexFiles) {
  const path = postsDir + '/' + file;
  let raw = fs.readFileSync(path, 'utf8');
  
  // Add noindex: true after seoDescription in frontmatter
  const newRaw = raw.replace(
    /(seoDescription:\s*['"][^'"]*['"])/,
    '$1\nnoindex: true'
  );
  
  if (newRaw !== raw) {
    fs.writeFileSync(path, newRaw, 'utf8');
    console.log('Added noindex:', file);
  } else {
    // Try adding after seoTitle if no seoDescription
    const newRaw2 = raw.replace(
      /(seoTitle:\s*['"][^'"]*['"])/,
      '$1\nnoindex: true'
    );
    if (newRaw2 !== raw) {
      fs.writeFileSync(path, newRaw2, 'utf8');
      console.log('Added noindex (after seoTitle):', file);
    } else {
      console.log('NOT updated:', file);
    }
  }
}
console.log('Done');