#!/usr/bin/env node
/**
 * Создаёт каркас статьи для рубрики «Копилка знаний» (skaz-kray.ru).
 *
 * Usage:
 *   node new-article.cjs <slug> "<Заголовок статьи>" [--date "YYYY-MM-DD HH:mm:ss"]
 *
 * Скрипт только пишет frontmatter и проверяет уникальность слага.
 * Текст статьи и обложку готовит агент по SKILL.md.
 */

const fs = require('node:fs');
const path = require('node:path');

const POSTS_DIR = path.resolve(process.cwd(), 'src/content/posts');

function pad(n) {
  return String(n).padStart(2, '0');
}

function nowStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 12:00:00`;
}

function main() {
  const args = process.argv.slice(2);
  const slug = args[0];
  const title = args[1];
  let date = nowStamp();

  const dateIdx = args.indexOf('--date');
  if (dateIdx !== -1 && args[dateIdx + 1]) date = args[dateIdx + 1];

  if (!slug || !title) {
    console.error('Usage: node new-article.cjs <slug> "<Заголовок>" [--date "YYYY-MM-DD HH:mm:ss"]');
    process.exit(1);
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    console.error(`Failure: slug must be latin/digits/hyphens only, got "${slug}"`);
    process.exit(1);
  }
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(date)) {
    console.error(`Failure: date must be "YYYY-MM-DD HH:mm:ss", got "${date}"`);
    process.exit(1);
  }
  if (!fs.existsSync(POSTS_DIR)) {
    console.error(`Failure: posts directory not found: ${POSTS_DIR}`);
    process.exit(1);
  }

  const file = path.join(POSTS_DIR, `${slug}.md`);
  if (fs.existsSync(file)) {
    console.error(`Failure: post already exists: ${path.relative(process.cwd(), file)}`);
    process.exit(1);
  }

  const safeTitle = title.replace(/'/g, "''");
  const content = `---
title: '${safeTitle}'
date: '${date}'
cover: /images/posts/${slug}-cover.jpg
categories:
  - kopilka-znanij
  - stati
seoTitle: '${safeTitle}'
seoDescription: >-
  ЗАПОЛНИТЬ: 140-160 символов — о чём статья и чем полезна.
---

ЗАПОЛНИТЬ: лид на 2-4 предложения, затем ## подзаголовки.
`;

  fs.writeFileSync(file, content, 'utf8');
  console.log(`Success: created ${path.relative(process.cwd(), file)}`);
  console.log(`Next: обложка -> public/images/posts/${slug}-cover.jpg (1280px, JPEG, ~82)`);
  console.log(`URL: /${slug}/ , рубрика: /category/stati/kopilka-znanij/`);
}

try {
  main();
} catch (err) {
  console.error(`Failure: ${err.message}`);
  process.exit(1);
}
