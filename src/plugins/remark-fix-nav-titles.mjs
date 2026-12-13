import titles from '../data/slug-titles.json';

const PREFIXES = [
  '← Предыдущая запись серии: ',
  'Следующая запись серии →: ',
  '← Предыдущая в рубрике: ',
  'Следующая в рубрике →: ',
];

export function remarkFixNavTitles() {
  return function transformer(tree) {
    walk(tree);
  };

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'link' && Array.isArray(node.children) && node.children.length === 1) {
      const child = node.children[0];
      if (child?.type === 'text' && typeof child.value === 'string') {
        for (const prefix of PREFIXES) {
          if (child.value.startsWith(prefix)) {
            const href = String(node.url || '').replace(/^\/+|\/+$/g, '');
            const slug = href.split('/').pop();
            const title = titles[slug];
            if (title) child.value = prefix + title;
            break;
          }
        }
      }
    }
    if (Array.isArray(node.children)) node.children.forEach(walk);
  }
}
