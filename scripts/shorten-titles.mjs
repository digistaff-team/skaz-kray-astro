import fs from 'fs';

const postsDir = 'src/content/posts';

const newTitles = {
  'granty-i-subsidii-fermeram-2027.md': 'Как фермеру получить до 70 млн руб.: гранты и субсидии 2027',
  'priglashaem-na-prazdnik-tryox-energij-zemli-vozduxa-i-vody-troica-1-2-iyunya-2013-goda.md': 'Приглашаем на праздник трёх энергий: Земли, Воздуха и Воды — Троица 1-2 июня 2013',
  'osennaya-posadka-derevev-i-kustarnikov-na-kubani.md': 'Осенняя посадка деревьев и кустарников на Кубани: что удобрить',
  'kopa-kopnoe-pravo-chast-2-kopa-sejchas-kopa-v-poselenii-rodovyx-pomestij.md': 'Копа и копное право, часть 2: копа сейчас в поселении родовых поместий',
  'raduzhnye-shariki-detskoe-schaste-shou-mylnyx-puzyrej-v-skazochnom-krae.md': 'Радужные шарики — детское счастье: шоу мыльных пузырей в Сказочном Крае',
  'skaz-o-tom-kak-proshyol-prazdnik-marafon-zdorovya-2015-vokrug-grigorevskoj.md': 'Сказ: как прошёл Марафон Здоровья 2015 у станции Григорьевская'
};

for (const [file, newTitle] of Object.entries(newTitles)) {
  const path = postsDir + '/' + file;
  let raw = fs.readFileSync(path, 'utf8');
  
  // Replace title in frontmatter
  const newRaw = raw.replace(
    /title:\s*['"][^'"]*['"]/,
    `title: "${newTitle.replace(/"/g, '\\"')}"`
  );
  
  if (newRaw !== raw) {
    fs.writeFileSync(path, newRaw, 'utf8');
    console.log('Updated:', file, '|', newTitle.length, 'chars');
  } else {
    console.log('NOT updated:', file);
  }
}
console.log('Done');