import fs from 'fs';

const postsDir = 'src/content/posts';

// Fix znakomstvo-s-pchyolami.md
{
  const f = 'znakomstvo-s-pchyolami.md';
  const path = postsDir + '/' + f;
  let raw = fs.readFileSync(path, 'utf8');
  const fmEnd = raw.indexOf('\n---', 4);
  const fmFull = raw.slice(0, fmEnd + 4);
  const body = raw.slice(fmEnd + 4);

  // Fix heading hierarchy:
  // The page title (from frontmatter) is h1
  // Content should start with h2, then h3, etc.
  // Current: multiple h1, h6
  // Fix: remove empty h1, convert h1->h2, h6->h3

  let newBody = body
    // Remove empty h1 tags
    .replace(/<h1>\s*<\/h1>/gi, '')
    // Convert remaining h1 to h2 (content sections)
    .replace(/<h1>([\s\S]*?)<\/h1>/gi, '<h2>$1</h2>')
    // Convert h6 to h3 (subsections)
    .replace(/<h6>([\s\S]*?)<\/h6>/gi, '<h3>$1</h3>')
    // Convert h5 to h3 if any
    .replace(/<h5>([\s\S]*?)<\/h5>/gi, '<h3>$1</h3>')
    // Convert h4 to h2 if any
    .replace(/<h4>([\s\S]*?)<\/h4>/gi, '<h2>$1</h2>');

  const newRaw = fmFull + newBody;
  fs.writeFileSync(path, newRaw, 'utf8');
  console.log('Fixed:', f);
}

// Fix dorozhnyj-vopros-5-otchet-o-vypolnennoj-rabote.md
{
  const f = 'dorozhnyj-vopros-5-otchet-o-vypolnennoj-rabote.md';
  const path = postsDir + '/' + f;
  let raw = fs.readFileSync(path, 'utf8');
  const fmEnd = raw.indexOf('\n---', 4);
  const fmFull = raw.slice(0, fmEnd + 4);
  const body = raw.slice(fmEnd + 4);

  // Current: h4 (top), h5, h5
  // Should be: h2 (top), h3, h3
  let newBody = body
    .replace(/<h4>([\s\S]*?)<\/h4>/gi, '<h2>$1</h2>')
    .replace(/<h5>([\s\S]*?)<\/h5>/gi, '<h3>$1</h3>')
    .replace(/<h6>([\s\S]*?)<\/h6>/gi, '<h3>$1</h3>');

  const newRaw = fmFull + newBody;
  fs.writeFileSync(path, newRaw, 'utf8');
  console.log('Fixed:', f);
}

console.log('Done');