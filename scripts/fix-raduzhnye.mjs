import fs from 'fs';

const f = 'src/content/posts/raduzhnye-shariki-detskoe-schaste-shou-mylnyx-puzyrej-v-skazochnom-krae.md';

const newContent = `---
title: 'Радужные шарики — детское счастье: шоу мыльных пузырей'
date: '2015-10-03 15:36:21'
categories:
  - skazochnye-reportazhi
  - archive
  - stati
seoTitle: 'Радужные шарики — детское счастье: шоу мыльных пузырей в Сказочном Крае'
---

<p>Радужные шарики — детское счастье! Ищу мыльные пузыри в Сказочном Крае!</p>
`;

fs.writeFileSync('src/content/posts/raduzhnye-shariki-detskoe-schaste-shou-mylnyx-puzyrej-v-skazochnom-krae.md', newContent, 'utf8');
console.log('Fixed!');