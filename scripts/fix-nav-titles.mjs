#!/usr/bin/env node
/**
 * Rewrites post navigation link labels: slug → title.
 * Runs before astro build so rendered pages get human-readable nav text.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = path.join(root, 'src/content/posts');

function parseTitle(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const block = m[1];
  const multi = block.match(/^title:\s*>-?\s*\n((?:[ \t]+.+\n?)+)/m);
  if (multi) {
    return multi[1].split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
  }
  const simple = block.match(/^title:\s*["']?(.*?)["']?\s*$/m);
  if (simple) {
    const t = simple[1].trim();
    if (t && t !== '>-') return t;
  }
  return null;
}

const slugTitle = new Map();
for (const name of fs.readdirSync(postsDir)) {
  if (!name.endsWith('.md')) continue;
  const md = fs.readFileSync(path.join(postsDir, name), 'utf8');
  const title = parseTitle(md);
  if (title) slugTitle.set(name.replace(/\.md$/, ''), title);
}

const PREFIXES = [
  '← Предыдущая запись серии: ',
  'Следующая запись серии →: ',
  '← Предыдущая в рубрике: ',
  'Следующая в рубрике →: ',
];
const re = new RegExp(
  '\\[(' +
    PREFIXES.map((p) => p.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')).join('|') +
    ')([^\\]]+)\\]\\(([^)]+)\\)',
  'g'
);

let changed = 0;
for (const name of fs.readdirSync(postsDir)) {
  if (!name.endsWith('.md')) continue;
  const fp = path.join(postsDir, name);
  const md = fs.readFileSync(fp, 'utf8');
  const next = md.replace(re, (full, prefix, label, href) => {
    const slug = href.replace(/^\/+|\/+$/g, '').split('/').pop();
    const title = slugTitle.get(slug);
    if (!title || label === title) return full;
    return `[${prefix}${title}](${href})`;
  });
  if (next !== md) {
    fs.writeFileSync(fp, next);
    changed++;
  }
}
console.log(`[fix-nav-titles] updated ${changed} posts (${slugTitle.size} titles known)`);
