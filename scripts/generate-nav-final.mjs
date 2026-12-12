import fs from 'fs';

const files = fs.readdirSync('src/content/posts').filter(f => f.endsWith('.md'));

// Get all posts with metadata - READ ONLY frontmatter, don't modify it
const posts = [];
for (const f of files) {
  const raw = fs.readFileSync('src/content/posts/' + f, 'utf8');
  
  if (!raw.startsWith('---')) continue;
  const fmEnd = raw.indexOf('\n---', 4);
  if (fmEnd === -1) continue;
  const fm = raw.slice(0, fmEnd);
  const fmFull = raw.slice(0, fmEnd + 4); // Keep frontmatter intact with closing ---
  const body = raw.slice(fmEnd + 4);
  
  const dateMatch = fm.match(/date:\s*['"]([^'"]+)['"]/);
  const date = dateMatch ? new Date(dateMatch[1]) : null;
  
  const cats = [];
  for (const line of fm.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === 'categories:') { continue; }
    if (trimmed.startsWith('- ')) {
      cats.push(trimmed.slice(2).trim().replace(/['"]/g, ''));
    }
  }
  
  const slug = f.replace(/\.md$/, '');
  const titleMatch = fm.match(/title:\s*['"]([^'"]+)['"]/);
  const title = titleMatch ? titleMatch[1] : slug;
  
  posts.push({ file: f, slug, title, date, categories: cats, body, fmFull });
}

// Define series categories
const seriesCategories = [
  'pomeste-grushko-duby-kolduny',
  'pomeste-rudenko-agudariya', 
  'pomeste-dolina-yablon',
  'pomeste-shaninyx',
  'pomeste-slavnoe',
  'pomeste-muzyka-vetra',
  'pomeste-andrika',
  'pomeste-malinovskix',
  'pomeste-schastlivoe',
  'pomeste-alxovskix-mechta',
];

// Main categories
const mainCategories = ['dnevniki-pomestij', 'stati', 'skazochnye-reportazhi', 'kopilka-znanij', 'novosti', 'archive'];

// Build navigation for each post
for (const post of posts) {
  let navLinks = [];
  
  // 1. Series prev/next
  for (const seriesCat of seriesCategories) {
    if (post.categories.includes(seriesCat)) {
      const seriesPosts = posts
        .filter(p => p.categories.includes(seriesCat) && p.date)
        .sort((a,b) => a.date - b.date);
      
      const idx = seriesPosts.findIndex(p => p.slug === post.slug);
      if (idx > 0) {
        const prev = seriesPosts[idx - 1];
        navLinks.push({type: 'prev_series', title: '← Предыдущая запись серии', slug: prev.slug, titleText: prev.title});
      }
      if (idx < seriesPosts.length - 1) {
        const next = seriesPosts[idx + 1];
        navLinks.push({type: 'next_series', title: 'Следующая запись серии →', slug: next.slug, titleText: next.title});
      }
      break;
    }
  }
  
  // 2. Main category prev/next
  for (const mainCat of mainCategories) {
    if (post.categories.includes(mainCat)) {
      const catPosts = posts
        .filter(p => p.categories.includes(mainCat) && p.date)
        .sort((a,b) => a.date - b.date);
      
      const idx = catPosts.findIndex(p => p.slug === post.slug);
      if (idx > 0) {
        const prev = catPosts[idx - 1];
        navLinks.push({type: 'prev_cat', title: '← Предыдущая в рубрике', slug: prev.slug, titleText: prev.title});
      }
      if (idx < catPosts.length - 1) {
        const next = catPosts[idx + 1];
        navLinks.push({type: 'next_cat', title: 'Следующая в рубрике →', slug: next.slug, titleText: next.title});
      }
      break;
    }
  }
  
  // Generate markdown for navigation
  if (navLinks.length > 0) {
    let navMd = '\n---\n\n### Навигация\n\n';
    navLinks.forEach(link => {
      navMd += `[${link.title}: ${link.titleText}](${link.slug}/)\n\n`;
    });
    
    // Append to body - just append, don't touch existing content
    post.newBody = post.body.trim() + navMd;
  }
}

// Count and show
const withNav = posts.filter(p => p.newBody).length;
console.log('Posts with new navigation:', withNav);

// Write updated posts - READ original file, replace body only
let updated = 0;
for (const post of posts) {
  if (post.newBody) {
    // Read original file again to be safe
    const raw = fs.readFileSync('src/content/posts/' + post.file, 'utf8');
    const fmEnd = raw.indexOf('\n---', 4);
    const fmFull = raw.slice(0, fmEnd + 4);
    
    const newRaw = fmFull + post.newBody;
    fs.writeFileSync('src/content/posts/' + post.file, newRaw, 'utf8');
    updated++;
  }
}
console.log('Total updated:', updated);