import fs from 'fs';

const fixes = {
  'priglashaem-na-prazdnik-tryox-energij-zemli-vozduxa-i-vody-troica-1-2-iyunya-2013-goda.md': 'Приглашаем на праздник трёх энергий: Земли, Воздуха и Воды — Троица 1-2 июня 2013',
  'raduzhnye-shariki-detskoe-schaste-shou-mylnyx-puzyrej-v-skazochnom-krae.md': 'Радужные шарики — детское счастье: шоу мыльных пузырей в Сказочном Крае'
};

for (const [file, newTitle] of Object.entries(fixes)) {
  const path = 'src/content/posts/' + file;
  let raw = fs.readFileSync(path, 'utf8');
  
  // Replace the title line - match title: "..." including multiline
  const newRaw = raw.replace(
    /title:\s*"[\s\S]*?"/,
    'title: "' + newTitle.replace(/"/g, '\\"') + '"'
  );
  
  if (raw !== newRaw) {
    fs.writeFileSync('src/content/posts/' + file, newRaw, 'utf8');
    console.log('Updated:', file);
  } else {
    console.log('NOT updated:', file);
  }
}
console.log('Done');