// Анонс статьи в чат жителей и канал от @SkazKray_bot — запуск ОДНОЙ командой:
// //
//   node scripts/announce-post.mjs              # анонс свежей статьи (по date)
//   node scripts/announce-post.mjs --dry-run    # показать план, ничего не шлать
//   node scripts/announce-post.mjs --slug <slug>  # конкретная статья
// //
// Сообщение: шапка + описание статьи + inline-кнопка «Читать статью на сайте» (в чат)
//            тот же текст БЕЗ кнопки — в канал https://t.me/skaz_kray
//            plain-текст (без HTML) — в MAX-канал https://max.ru/channel_skazkray
// (формат согласован с правкой анонса от 24.10.2026 — менять здесь же).
// //
// Как работает: чистый Node.js + fetch к api.telegram.org и botapi.max.ru. Никакого PHP/SSH.
// Конфиг читается из переменных окружения (или .env):
//   BOT_TOKEN           — токен @SkazKray_bot
//   GROUP_CHAT_ID       — chat_id «Общего чата СК» (по умолчанию -1001831453321)
//   ARTICLE_CHANNEL_ID  — chat_id канала «Сказочный Край» (по умолчанию -1001950584426)
//   SKAZKRAY_MAX_BOT_TOKEN — токен бота MAX (админ канала https://max.ru/channel_skazkray)
//   SKAZKRAY_MAX_CHANNEL_ID — chat_id MAX-канала (отрицательный, вида -82...)
// Дубли отсекает локальный кэш: файл .announce-cache.json в корне проекта.
// Ключ кэша: context (post-announce:<slug> для чата, :channel для TG-канала, :max для MAX-канала).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { postSlug } from '../src/lib/utils.js';
import { request, ProxyAgent } from 'undici';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const POSTS_DIR = path.join(ROOT, 'src', 'content', 'posts');
const CACHE_FILE = path.join(ROOT, '.announce-cache.json');
const SITE = 'https://skaz-kray.ru';
// Дефолты (могут перекрываться env):
const DEFAULT_GROUP_CHAT_ID = '-1001831453321';
const DEFAULT_ARTICLE_CHANNEL_ID = '-1001950584426';
const BUTTON_TEXT = 'Читать статью на сайте';
const HEADER = '📰 Новая статья на сайте';
const TELEGRAM_API = 'https://api.telegram.org/bot';
const MAX_API = 'https://botapi.max.ru';

// ---------- CLI ----------

const args = process.argv.slice(2);
const opts = { slug: null, url: null, dryRun: false, force: false, help: false, pending: false, since: null };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--dry-run') opts.dryRun = true;
  else if (a === '--force') opts.force = true;
  else if (a === '--pending') opts.pending = true;
  else if (a === '--help' || a === '-h') opts.help = true;
  else if (a === '--slug' || a === '--url') {
    const v = args[++i];
    if (!v) fail(`после ${a} нужен аргумент`);
    if (a === '--slug') opts.slug = v; else opts.url = v;
  } else if (a === '--since') {
    const v = args[++i];
    if (!v || !/^\d+$/.test(v)) fail('после --since нужно число дней');
    opts.since = Number(v);
  } else fail(`неизвестный аргумент: ${a} (см. --help)`);
}

if (opts.help) {
  console.log(`Использование: node scripts/announce-post.mjs [options]

Публикует анонс статьи от @SkazKray_bot в три места:
  1. Чат «Общий чат СК» (GROUP_CHAT_ID) — текст + кнопка «Читать статью на сайте»
  2. Канал «Сказочный Край» (ARTICLE_CHANNEL_ID, https://t.me/skaz_kray) — только текст
  3. MAX-канал «Сказочный Край» (SKAZKRAY_MAX_CHANNEL_ID, https://max.ru/channel_skazkray) — plain-текст

Конфиг через переменные окружения:
  BOT_TOKEN            — токен бота @SkazKray_bot (обязателен)
  GROUP_CHAT_ID        — chat_id чата жителей (по умолчанию ${DEFAULT_GROUP_CHAT_ID})
  ARTICLE_CHANNEL_ID   — chat_id канала (по умолчанию ${DEFAULT_ARTICLE_CHANNEL_ID})
  SKAZKRAY_MAX_BOT_TOKEN   — токен бота MAX (админ MAX-канала)
  SKAZKRAY_MAX_CHANNEL_ID  — chat_id MAX-канала (отрицательный, вида -82...)

Options:
  --slug <slug>   анонсировать конкретную статью (слаг из URL)
  --url <url>     то же, но полный URL: https://skaz-kray.ru/<slug>/
  --pending       анонсировать статьи за последние N дней, по которым в кэше
                  нет анонса (режим автодеплоя); окно задаёт --since, по умолчанию 7
  --since <дни>   окно для --pending, по умолчанию 7
  --dry-run       ничего не отправлять: план + проверка дублей в кэше
  --force         отправить, даже если анонс уже был в кэше
  --help          эта справка

Без --slug/--url анонсируется самая свежая статья (по date во frontmatter).
Повторный запуск безопасен: уже опубликованный анонс пропускается (кэш).`);
  process.exit(0);
}
// ---------- Конфиг из env ----------

function getConfig() {
  // Пробуем прочитать .env в корне проекта (простой парсер, без зависимостей)
  const envPath = path.join(ROOT, '.env');
  const env = {};
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    // Нормализуем окончания строк: \r\n -> \n
    for (const line of content.replace(/\r\n/g, '\n').split('\n')) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/);
      if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  // process.env имеет приоритет над .env
  // Поддерживаем несколько форматов прокси:
  // 1. HTTP_PROXY=host:port:login:pass  (из .env)
  // 2. TELEGRAM_PROXY_URL=http://host:port (+ PROXY_LOGIN/PROXY_PASS)
  let finalProxyUrl = '';

  const httpProxy = process.env.HTTP_PROXY || env.HTTP_PROXY || '';
  if (httpProxy && httpProxy !== 'off' && httpProxy !== 'none' && httpProxy !== '0') {
    // Формат: host:port:login:pass
    if (httpProxy.startsWith('http')) {
      // уже полный URL (http://login:pass@host:port) — проверяем до split(':')
      finalProxyUrl = httpProxy;
    } else {
      const parts = httpProxy.split(':');
      if (parts.length === 4) {
        const [host, port, login, pass] = parts;
        finalProxyUrl = `http://${login}:${pass}@${host}:${port}`;
      } else if (parts.length === 2) {
        // формат: host:port
        finalProxyUrl = `http://${httpProxy}`;
      }
    }
  }

  // Fallback на TELEGRAM_PROXY_URL
  if (!finalProxyUrl) {
    const telegramProxyUrl = process.env.TELEGRAM_PROXY_URL || env.TELEGRAM_PROXY_URL || '';
    if (telegramProxyUrl) {
      const proxyLogin = process.env.PROXY_LOGIN || env.PROXY_LOGIN || '';
      const proxyPass = process.env.PROXY_PASS || env.PROXY_PASS || '';
      if (proxyLogin && proxyPass && !telegramProxyUrl.includes('@')) {
        finalProxyUrl = telegramProxyUrl.replace(/^(https?:\/\/)(.+)$/, `$1${proxyLogin}:${proxyPass}@$2`);
      } else {
        finalProxyUrl = telegramProxyUrl;
      }
    }
  }

  return {
    botToken: process.env.BOT_TOKEN || env.BOT_TOKEN || '',
    groupChatId: process.env.GROUP_CHAT_ID || env.GROUP_CHAT_ID || DEFAULT_GROUP_CHAT_ID,
    articleChannelId: process.env.ARTICLE_CHANNEL_ID || env.ARTICLE_CHANNEL_ID || DEFAULT_ARTICLE_CHANNEL_ID,
    // MAX: парсер .env берёт ПОСЛЕДНЕЕ вхождение ключа — при дублях в .env
    // оставляйте только верный SKAZKRAY_MAX_CHANNEL_ID (отрицательный, -82...).
    maxBotToken: process.env.SKAZKRAY_MAX_BOT_TOKEN || env.SKAZKRAY_MAX_BOT_TOKEN || '',
    maxChannelId: process.env.SKAZKRAY_MAX_CHANNEL_ID || env.SKAZKRAY_MAX_CHANNEL_ID || '',
    proxyUrl: finalProxyUrl,
  };
}

// ---------- Кэш для дедупликации ----------

function loadCache() {
  if (fs.existsSync(CACHE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    } catch { /* игнорируем битый кэш */ }
  }
  return {};
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
}

function isDuplicate(cache, context) {
  return context in cache;
}

function markSent(cache, context, messageId, target) {
  cache[context] = { messageId, target, sentAt: new Date().toISOString() };
}

// ---------- Статьи ----------

/** "2026-10-24 12:00:00" | Date -> строка для сортировки/вывода (как в content.config.ts). */
function normalizeDate(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const p = (n) => String(n).padStart(2, '0');
    return `${v.getUTCFullYear()}-${p(v.getUTCMonth() + 1)}-${p(v.getUTCDate())} `
      + `${p(v.getUTCHours())}:${p(v.getUTCMinutes())}:${p(v.getUTCSeconds())}`;
  }
  const s = String(v ?? '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/);
  if (m) return `${m[1]} ${m[2]}`;
  const d = s.match(/^(\d{4}-\d{2}-\d{2})$/);
  return d ? `${d[1]} 00:00:00` : s;
}

function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) fail(`нет каталога ${POSTS_DIR}`);
  const names = fs.readdirSync(POSTS_DIR, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.md'));
  return names.map((rel) => {
    const id = rel.split(/[\\/]/).join('/').replace(/\.md$/, '');
    const { data, content } = matter(fs.readFileSync(path.join(POSTS_DIR, rel), 'utf8'));
    if (!data.title) fail(`${rel}: во frontmatter нет title`);
    return {
      id,
      slug: postSlug(id),
      title: String(data.title),
      date: normalizeDate(data.date),
      seoDescription: typeof data.seoDescription === 'string' ? data.seoDescription.trim() : '',
      excerpt: typeof data.excerpt === 'string' ? data.excerpt.trim() : '',
      content,
      cover: typeof data.cover === 'string' ? data.cover.trim() : '',
    };
  });
}

function pickPost(posts) {
  if (opts.slug || opts.url) {
    let target = (opts.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (opts.url) {
      let u = opts.url.trim();
      if (!/^https?:\/\//i.test(u)) u = `${SITE}/${u}`;
      try {
        target = new URL(u).pathname.replace(/^\/+|\/+$/g, '');
      } catch {
        fail(`некорректный URL: «${opts.url}»`);
      }
    }
    const found = posts.find((p) => p.slug === target || p.id === target);
    if (!found) fail(`статья со слагом «${target}» не найдена в src/content/posts/`);
    return found;
  }
  const dated = posts.filter((p) => p.date).sort((a, b) => b.date.localeCompare(a.date));
  if (!dated.length) fail('не найдено ни одной статьи с date во frontmatter');
  return dated[0];
}

/** Описание для анонса: seoDescription -> excerpt -> черновик из тела. */
function descriptionOf(p) {
  if (p.seoDescription) return { text: p.seoDescription, src: 'seoDescription' };
  if (p.excerpt) return { text: p.excerpt, src: 'excerpt' };
  const plain = p.content
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) fail(`у статьи «${p.title}» нет ни seoDescription, ни excerpt, ни текста — заполните одно из полей`);
  return {
    text: plain.length > 250 ? plain.slice(0, 250).replace(/\s+\S*$/, '') + '…' : plain,
    src: 'черновик из тела',
  };
}

/** Первый существенный абзац статьи (пропускаем короткие приветствия). Обрезаем до ~300 симв. */
function firstSubstantialParagraph(p) {
  // ВАЖНО: абзацы режем ДО схлопывания пробелов — иначе \s+ съедает \n\n
  // и split('\n\n') всегда даёт один кусок (пропуск приветствия не работает).
  const raw = p.content
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '');
  const paragraphs = raw.split(/\n\s*\n/)
    .map((s) => s.replace(/[*_~`>]+/g, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0);
  for (const para of paragraphs) {
    if (para.length > 80 && !/^(Дорогие друзья|Привет|Здравствуй|Уважаемые)/i.test(para)) {
      return para.length > 300 ? para.slice(0, 300).replace(/\s+\S*$/, '') + '…' : para;
    }
  }
  if (!paragraphs.length) return '';
  const first = paragraphs[0];
  return first.length > 300 ? first.slice(0, 300).replace(/\s+\S*$/, '') + '…' : first;
}

/** Текст для канала: заголовок + первый абзац + ссылка + хештеги. */
function channelTextOf(p, url) {
  const firstPara = firstSubstantialParagraph(p);
  const hashtags = '#СказочныйКрай #НовостиПоселения #Кубань';
  return `<b>${p.title}</b>\n\n${firstPara}\n\nЧитайте <a href="${url}">продолжение на сайте</a>\n\n${hashtags}`;
}

/** Экранирование HTML для MAX (сообщение уходит с format: 'html'). */
function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Текст для MAX-канала: тот же состав, HTML (format: html) — ссылка спрятана под «продолжение на сайте». */
function maxChannelTextOf(p, url) {
  const firstPara = firstSubstantialParagraph(p);
  const hashtags = '#СказочныйКрай #НовостиПоселения #Кубань';
  return `${escapeHtml(p.title)}\n\n${escapeHtml(firstPara)}\n\nЧитайте <a href="${url}">продолжение на сайте</a>\n\n${hashtags}`;
}

// ---------- Telegram API ----------

let proxyAgent = null;

/**
 * Прочитать тело ответа undici: request() возвращает ПОТОК (BodyReadable),
 * а не строку — JSON.parse(stream) даёт "[object Object]", .slice() на нём
 * бросает TypeError. Поток читаем через .text(); строку возвращаем как есть.
 */
async function readBodyText(resBody) {
  if (resBody == null) return '';
  if (typeof resBody === 'string') return resBody;
  if (typeof resBody.text === 'function') return await resBody.text();
  return String(resBody);
}

function getProxyAgent(proxyUrl) {
  if (!proxyUrl) return null;
  if (!proxyAgent) {
    proxyAgent = new ProxyAgent(proxyUrl);
  }
  return proxyAgent;
}

async function sendMessage(botToken, chatId, text, replyMarkup = null, parseMode = null, proxyUrl = '', retries = 3) {
  const url = `${TELEGRAM_API}${botToken}/sendMessage`;
  const payload = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...(replyMarkup && { reply_markup: replyMarkup }),
    ...(parseMode && { parse_mode: parseMode }),
  };
  const body = JSON.stringify(payload);
  const options = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  };
  const agent = getProxyAgent(proxyUrl);
  if (agent) {
    options.dispatcher = agent;
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { statusCode, body: resBody } = await request(url, options);
      const data = JSON.parse(await readBodyText(resBody));
      if (statusCode !== 200 || !data.ok) {
        // Не повторяем при ошибках приложения (403, 400 и т.д.)
        if (statusCode < 500) {
          console.error(`Telegram API error (${statusCode}): ${data.description || JSON.stringify(data)}`);
          return null;
        }
        // 5xx — пробуем ещё раз
        throw new Error(`HTTP ${statusCode}: ${data.description || 'server error'}`);
      }
      return data.result.message_id;
    } catch (err) {
      const isLast = attempt === retries;
      if (isLast) {
        console.error(`Telegram API error after ${retries} attempts: ${err.message}`);
        return null;
      }
      console.warn(`Попытка ${attempt}/${retries} не удалась: ${err.message}. Ждём 2 сек...`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  return null;
}

/**
 * Отправить фото с подписью в Telegram (sendPhoto).
 * Файл берём локальный из public/ (как в MAX) — не зависим от доступности сайта.
 * Если файла нет или фото не отправилось — возвращаем null (вызывающий код
 * откатится на текстовое сообщение).
 */
async function sendPhoto(botToken, chatId, photoPath, caption, parseMode = null, proxyUrl = '', retries = 3) {
  const rel = String(photoPath || "").split("/").filter(Boolean).join("/");
  const publicPath = path.join(ROOT, 'public', rel);
  const filePath = fs.existsSync(publicPath) ? publicPath : photoPath;
  if (!filePath || !fs.existsSync(filePath)) return null;

  const url = `${TELEGRAM_API}${botToken}/sendPhoto`;
  const captionSafe = String(caption).slice(0, 1024);

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const form = new FormData();
      form.append('chat_id', String(chatId));
      form.append('caption', captionSafe);
      if (parseMode) form.append('parse_mode', parseMode);
      form.append('photo', new Blob([fs.readFileSync(filePath)]), path.basename(filePath));

      const options = { method: 'POST', body: form };
      const agent = getProxyAgent(proxyUrl);
      if (agent) options.dispatcher = agent;

      const { statusCode, body: resBody } = await request(url, options);
      const data = JSON.parse(await readBodyText(resBody));
      if (statusCode !== 200 || !data.ok) {
        if (statusCode < 500) {
          console.error(`Telegram API error (${statusCode}): ${data.description || JSON.stringify(data)}`);
          return null;
        }
        throw new Error(`HTTP ${statusCode}: ${data.description || 'server error'}`);
      }
      return data.result.message_id;
    } catch (err) {
      const isLast = attempt === retries;
      if (isLast) {
        console.error(`Telegram API error after ${retries} attempts: ${err.message}`);
        return null;
      }
      console.warn(`Попытка ${attempt}/${retries} не удалась: ${err.message}. Ждём 2 сек...`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  return null;
}

// ---------- MAX Bot API ----------

/**
 * Загрузить изображение в MAX и получить токен вложения.
 *
 * MAX не принимает внешний URL картинки как вложение к посту
 * (payload.url даёт «proto.payload: Failed to upload image»), нужна загрузка:
 *   1) POST /uploads?type=image  → { url, token }
 *   2) POST <url> multipart/form-data, поле data = файл
 *   3) в сообщение идёт attachments: [{ type:'image', payload:{ token } }]
 * Файл берём локальный из public/ — не зависим от доступности сайта.
 *
 * @param {string} botToken
 * @param {string} coverPath - путь из frontmatter, например /images/posts/x-cover.jpg
 * @returns {Promise<string|null>} токен вложения или null
 */
async function uploadMaxImage(botToken, coverPath) {
  if (!botToken || !coverPath) return null;
  const rel = coverPath.replace(/^\/+/, '');
  // На Windows path.isAbsolute('/images/...') === true, поэтому URL-путь
  // сайта (с ведущим слэшем) сначала пробуем как файл в public/.
  const publicPath = path.join(ROOT, 'public', rel);
  const filePath = fs.existsSync(publicPath) ? publicPath : coverPath;
  if (!fs.existsSync(filePath)) {
    console.error(`MAX upload: файл обложки не найден — ${filePath}`);
    return null;
  }

  // 1. Получить URL загрузки.
  let uploadUrl = '';
  let uploadToken = '';
  try {
    const r = await request(`${MAX_API}/uploads?type=image`, {
      method: 'POST',
      headers: { Authorization: botToken },
    });
    const txt = await readBodyText(r.body);
    const info = JSON.parse(txt);
    if (r.statusCode !== 200 || !info || typeof info.url !== 'string') {
      console.error(`MAX upload: не получил URL (${r.statusCode}): ${txt.slice(0, 200)}`);
      return null;
    }
    uploadUrl = info.url;
    uploadToken = typeof info.token === 'string' ? info.token : '';
  } catch (err) {
    console.error(`MAX upload: ошибка запроса /uploads — ${err.message}`);
    return null;
  }

  // 2. Загрузить файл (multipart/form-data, поле data).
  // ВАЖНО: собираем multipart вручную (Buffer + Content-Length). undici с
  // FormData/Blob шлёт chunked-тело, и iu.oneme.ru рвёт соединение
  // (UND_ERR_SOCKET: other side closed). С фиксированным Content-Length — 200.
  try {
    const buf = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    const boundary = `----maxannounce${Date.now()}${Math.random().toString(16).slice(2)}`;
    const head = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="data"; filename="${path.basename(filePath)}"\r\nContent-Type: ${mime}\r\n\r\n`,
      'utf8'
    );
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
    const body = Buffer.concat([head, buf, tail]);

    const up = await request(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: botToken,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(body.length),
      },
      body,
    });
    const upTxt = await readBodyText(up.body);
    if (up.statusCode !== 200 && up.statusCode !== 201) {
      console.error(`MAX upload: загрузка файла не удалась (${up.statusCode}): ${upTxt.slice(0, 200)}`);
      return null;
    }
    let upData = null;
    try { upData = JSON.parse(upTxt); } catch { /* not json */ }
    // Ответ: { photos: { "0": { token } } } (ключ — индекс фото) либо uploadToken из шага 1.
    const photo = upData && upData.photos && typeof upData.photos === 'object'
      ? (upData.photos['0'] || Object.values(upData.photos)[0])
      : null;
    const token = uploadToken
      || (photo && photo.token)
      || (upData && upData.token)
      || '';
    if (!token) {
      console.error(`MAX upload: в ответе нет токена: ${upTxt.slice(0, 200)}`);
      return null;
    }
    return String(token);
  } catch (err) {
    console.error(`MAX upload: ошибка загрузки файла — ${err.message}`);
    return null;
  }
}

/**
 * Отправить пост в MAX-канал: POST https://botapi.max.ru/messages?chat_id=…
 * (контракт — как sendMaxMessage в residents-v2/src/lib/max.ts, только
 * вместо user_id для лички — chat_id канала). Токен — в заголовке Authorization.
 * Возвращает messageId или null.
 * ⚠️ MAX API недоступно через корпоративный прокси — запрос идёт напрямую.
 *
 * Если передан coverPath, картинка сначала загружается (uploadMaxImage) и
 * уходит вложением с токеном. Не удалось загрузить — отправляем текстом.
 *
 * @param {string} botToken - токен бота MAX
 * @param {string} chatId - chat_id MAX-канала (отрицательный, вида -82...)
 * @param {string} text - текст анонса
 * @param {string} [coverPath] - путь обложки из frontmatter (/images/posts/…)
 * @param {boolean} [disableLinkPreview=true] - отключить превью ссылки
 * @param {number} [retries=1] - число попыток (1 = без повторов: MAX API не идемпотентна, повтор после сетевой ошибки даёт дубль в канале)
 * @returns {Promise<string|null>} messageId или null
 */
async function sendMaxMessage(botToken, chatId, text, coverPath = '', disableLinkPreview = true, retries = 1) {
  if (!botToken || !chatId || !text) return null;
  const url = `${MAX_API}/messages?chat_id=${encodeURIComponent(chatId)}&disable_link_preview=${!!disableLinkPreview}`;

  // Вложение — только по токену загруженного файла (см. uploadMaxImage).
  const token = coverPath ? await uploadMaxImage(botToken, coverPath) : null;
  if (token) {
    console.log(`MAX: обложка загружена, токен ${token.slice(0, 16)}…`);
  } else if (coverPath) {
    console.warn('MAX: обложку загрузить не удалось — отправляю текстом');
  }
  // format: 'html' — чтобы ссылка была спрятана под словами «продолжение на сайте».
  const makeBody = (withToken) => JSON.stringify(withToken
    ? { text, format: 'html', attachments: [{ type: 'image', payload: { token } }] }
    : { text, format: 'html' });

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { statusCode, body: resBody } = await request(url, {
        method: 'POST',
        headers: { Authorization: botToken, 'Content-Type': 'application/json' },
        body: makeBody(Boolean(token)),
      });
      const resText = await readBodyText(resBody);
      let data = null;
      try { data = JSON.parse(resText); } catch { /* не JSON */ }
      if (data && data.code === undefined && data.message && (data.message.id || data.message.message_id)) {
        return String(data.message.id ?? data.message.message_id);
      }
      // Успех без разбора message.id: HTTP 200/201 и нет поля code (контракт как в residents-v2
      // maxChatMemberStatus: code === undefined). Раньше такой ответ ошибочно считался провалом,
      // хотя сообщение на самом деле ушло в канал (дубль при перезапуске).
      if ((statusCode === 200 || statusCode === 201) && data && data.code === undefined) {
        return String(data.message?.id ?? data.message?.message_id ?? 'sent');
      }
      // Файл ещё не обработан на стороне MAX — повторяем с паузой, но уже текстом.
      if (data && data.code === 'attachment.not.ready') {
        const textOnly = await request(url, {
          method: 'POST',
          headers: { Authorization: botToken, 'Content-Type': 'application/json' },
          body: makeBody(false),
        });
        const textOnlyBody = await readBodyText(textOnly.body);
        let d2 = null;
        try { d2 = JSON.parse(textOnlyBody); } catch { /* not json */ }
        if ((textOnly.statusCode === 200 || textOnly.statusCode === 201) && d2 && d2.code === undefined) {
          console.warn('MAX: вложение не готово — отправил текстом');
          return String(d2.message?.id ?? d2.message?.message_id ?? 'sent');
        }
        console.error(`MAX API error после attachment.not.ready: ${textOnlyBody.slice(0, 200)}`);
        return null;
      }
      // Ответ есть, но с ошибкой (неверный chat_id, бот не админ и т.п.) — повтор не поможет.
      console.error(`MAX API error (${statusCode}): ${(resText || '').slice(0, 300)}`);
      return null;
    } catch (err) {
      if (attempt === retries) {
        console.error(`MAX API error after ${retries} attempts: ${err.message}`);
        return null;
      }
      console.warn(`Попытка ${attempt}/${retries} не удалась: ${err.message}. Ждём 2 сек...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return null;
}

// ---------- Публикация ----------

function fail(msg) {
  console.error(`ОШИБКА: ${msg}`);
  process.exit(1);
}

const config = getConfig();
if (!config.botToken && !opts.dryRun) {
  fail('BOT_TOKEN не задан. Установите переменную окружения BOT_TOKEN или добавьте в .env');
}

const posts = loadPosts();

/**
 * Режим автодеплоя: статьи за последние N дней, которых нет в кэше.
 */
function pickPending() {
  const sinceDays = opts.since ?? 7;
  const now = Date.now();
  const from = new Date(now - sinceDays * 86400000);
  const p = (n) => String(n).padStart(2, '0');
  const fromStr = `${from.getFullYear()}-${p(from.getMonth() + 1)}-${p(from.getDate())} 00:00:00`;
  return posts
    .filter((x) => x.date && x.date >= fromStr)
    .sort((a, b) => a.date.localeCompare(b.date));
}

const targets = opts.pending ? pickPending() : [pickPost(posts)];

if (targets.length === 0) {
  console.log(`Нет статей за последние ${opts.since ?? 7} дн. — анонсировать нечего.`);
  process.exit(0);
}
if (!opts.pending && targets.length > 1) fail('внутренняя ошибка: несколько целей без --pending');

const cache = loadCache();
let failed = 0;

for (const post of targets) {
  const desc = descriptionOf(post);
  const text = `${HEADER}\n\n${desc.text}`;
  const url = `${SITE}/${post.slug}/`;
  const context = `post-announce:${post.slug}`;
  const channelContext = `${context}:channel`;
  const maxContext = `${context}:max`;

  if (text.length > 4000) {
    console.error(`ПРОПУСК: текст анонса «${post.title}» слишком длинный (${text.length} > 4000)`);
    failed++;
    continue;
  }

  // Проверка дублей в кэше
  const chatDuplicate = isDuplicate(cache, context);
  const channelDuplicate = isDuplicate(cache, channelContext);
  const maxDuplicate = isDuplicate(cache, maxContext);
  const maxConfigured = Boolean(config.maxBotToken && config.maxChannelId);

  console.log(`\n=== ${post.title} ===`);
  console.log('Дата:     ' + post.date);
  console.log('URL:      ' + url);
  console.log('Описание: ' + desc.src);
  console.log(`Режим:    ${opts.dryRun ? 'dry-run' : 'боевой'}${opts.force ? ' + force' : ''}${opts.pending ? ' + pending' : ''}`);

  if (opts.dryRun) {
    console.log(`Чат:      ${chatDuplicate ? 'SKIP (уже в кэше)' : 'БУДЕТ ОТПРАВЛЕН'}`);
    console.log(`Канал:    ${channelDuplicate ? 'SKIP (уже в кэше)' : 'БУДЕТ ОТПРАВЛЕН'}`);
    console.log(`MAX-канал: ${!maxConfigured ? 'SKIP (SKAZKRAY_MAX_BOT_TOKEN/SKAZKRAY_MAX_CHANNEL_ID не заданы)' : maxDuplicate ? 'SKIP (уже в кэше)' : 'БУДЕТ ОТПРАВЛЕН'}`);
    continue;
  }

  // 1. Отправка в чат (с кнопкой)
  if (!chatDuplicate || opts.force) {
    const markup = JSON.stringify({
      inline_keyboard: [[{ text: BUTTON_TEXT, url }]],
    });
    const messageId = await sendMessage(config.botToken, config.groupChatId, text, markup, null, config.proxyUrl);
    if (messageId) {
      markSent(cache, context, messageId, 'chat');
      saveCache(cache); // сразу на диск: падение после отправки не должно приводить к дублям при перезапуске
      console.log(`SENT:     message_id=${messageId} (chat)`);
    } else {
      console.error(`ERR:      отправка в чат не удалась`);
      failed++;
    }
  } else {
    console.log(`SKIP:     чат — уже в кэше (используйте --force для повторной отправки)`);
  }

  // 2. Отправка в канал (без кнопки, свой формат)
  if (config.articleChannelId && (!channelDuplicate || opts.force)) {
    const channelText = channelTextOf(post, url);
    let messageId = post.cover
      ? await sendPhoto(config.botToken, config.articleChannelId, post.cover, channelText, 'HTML', config.proxyUrl)
      : null;
    if (!messageId) {
      if (post.cover) console.warn('Фото в канал не отправилось — отправляю текстом');
      messageId = await sendMessage(config.botToken, config.articleChannelId, channelText, null, 'HTML', config.proxyUrl);
    }
    if (messageId) {
      markSent(cache, channelContext, messageId, 'channel');
      saveCache(cache); // сразу на диск — см. комментарий про чат выше
      console.log(`SENT_CHANNEL: message_id=${messageId} (channel)`);
    } else {
      console.error(`WARN:     отправка в канал не удалась (бот не админ или неверный chat_id)`);
      // Не считаем это фатальной ошибкой
    }
  } else if (!config.articleChannelId) {
    console.log(`SKIP:     канал — ARTICLE_CHANNEL_ID не задан`);
  } else {
    console.log(`SKIP:     канал — уже в кэше (используйте --force для повторной отправки)`);
  }

  // 3. Отправка в MAX-канал (plain-текст, свой формат)
  if (maxConfigured && (!maxDuplicate || opts.force)) {
    try {
      const maxText = maxChannelTextOf(post, url);
      const messageId = await sendMaxMessage(config.maxBotToken, config.maxChannelId, maxText, post.cover);
      if (messageId) {
        markSent(cache, maxContext, messageId, 'max-channel');
        console.log(`SENT_MAX: message_id=${messageId} (max-channel)`);
      } else {
        console.error(`WARN:     отправка в MAX-канал не удалась (бот не админ, неверный SKAZKRAY_MAX_CHANNEL_ID или нет доступа к botapi.max.ru)`);
        // Не считаем это фатальной ошибкой
      }
    } finally {
      // Кэш на диск сразу после попытки — даже при ошибке/падении посреди отправки,
      // иначе уже отправленное сообщение при перезапуске уйдёт дублем.
      saveCache(cache);
    }
  } else if (!maxConfigured) {
    console.log(`SKIP:     MAX-канал — SKAZKRAY_MAX_BOT_TOKEN/SKAZKRAY_MAX_CHANNEL_ID не заданы`);
  } else {
    console.log(`SKIP:     MAX-канал — уже в кэше (используйте --force для повторной отправки)`);
  }
}

saveCache(cache);

if (failed > 0) fail(`не удалось обработать ${failed} из ${targets.length}`);
process.exit(0);