import fs from 'fs';

const pagesDir = 'src/content/pages';

const descriptions = {
  'dlya-uchastnikov-sk.md': 'Информация для участников Сказочного Кraya: правила, документы, контакты, помощь новичкам.',
  'dokumenty.md': 'Документы поселения Сказочный Край: устав, положения, протоколы, разрешительные документы.',
  'ekskursii.md': 'Экскурсии по поселению Сказочный Край: маршруты, график, контакты для записи на экскурсию.'
};

for (const [file, desc] of Object.entries(descriptions)) {
  const path = pagesDir + '/' + file;
  let raw = fs.readFileSync(path, 'utf8');
  
  // Add seoDescription after title line (title without quotes)
  const newRaw = raw.replace(
    /(title:\s*[^\n]+)/,
    '$1\nseoDescription: "' + desc.replace(/"/g, '\\"') + '"'
  );
  
  if (newRaw !== raw) {
    fs.writeFileSync(path, newRaw, 'utf8');
    console.log('Updated:', file);
  } else {
    console.log('NOT updated:', file);
  }
}
console.log('Done');