import fs from 'fs';

const postsDir = 'src/content/posts';
const files = fs.readdirSync(postsDir).filter(f => f.endsWith('.md'));

let totalFixed = 0, emptyFixed = 0, trashFixed = 0;

for (const f of files) {
  const raw = fs.readFileSync(postsDir + '/' + f, 'utf8');
  const fmEnd = raw.indexOf('\n---', 4);
  const fmFull = raw.slice(0, fmEnd + 4);
  const body = raw.slice(fmEnd + 4);
  
  let newBody = body;
  let fileEmptyFixed = 0, fileTrashFixed = 0;
  
  // Process all img tags
  newBody = newBody.replace(/<img[^>]+>/gi, (match) => {
    // Extract src
    const srcMatch = match.match(/src=['"]([^'"]+)['"]/i);
    const src = srcMatch ? srcMatch[1] : '';
    
    // Extract current alt
    const altMatch = match.match(/alt=['"]([^'"]*)['"]/i);
    const currentAlt = altMatch ? altMatch[1] : '';
    
    // Extract filename from src for fallback
    let fallbackAlt = '';
    if (src) {
      const filename = src.split('/').pop().split('?')[0].split('#')[0];
      fallbackAlt = filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '').replace(/[-_]/g, ' ');
    }
    
    // Find nearby figcaption text for context
    const matchIndex = newBody.indexOf(match);
    let figcaptionText = '';
    if (matchIndex !== -1) {
      // Look for figcaption after the img
      const afterImg = newBody.slice(matchIndex + match.length, matchIndex + match.length + 500);
      const figMatch = afterImg.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
      if (figMatch) {
        figcaptionText = figMatch[1].replace(/<[^>]+>/g, '').trim();
      }
    }
    
    let newAlt = currentAlt;
    let fixed = false;
    
    if (currentAlt === '') {
      // Empty alt - use figcaption or filename
      newAlt = figcaptionText || fallbackAlt || 'Изображение';
      emptyFixed++;
      fixed = true;
    } else if (/^(IMG_|DSC_|[0-9]+$|[\u4e00-\u9fff]+)/.test(currentAlt) || currentAlt.length < 3) {
      // Trash alt - try figcaption or filename
      newAlt = figcaptionText || fallbackAlt || 'Изображение';
      trashFixed++;
      fixed = true;
    }
    
    if (fixed) {
      totalFixed++;
      // Replace alt in the match
      return match.replace(/alt=['"][^'"]*['"]/i, `alt="${newAlt.replace(/"/g, '\\"')}"`);
    }
    
    return match;
  });
  
  if (newBody !== body) {
    const newRaw = fmFull + newBody;
    fs.writeFileSync(postsDir + '/' + f, newRaw, 'utf8');
    console.log(`Fixed ${f}: ${fileEmptyFixed} empty, ${fileTrashFixed} trash`);
  }
}

console.log(`Total fixed: ${totalFixed} (empty: ${emptyFixed}, trash: ${trashFixed})`);