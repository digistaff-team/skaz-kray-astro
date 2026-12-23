# KODA.md

Этот файл служит инструктивным контекстом для ИИ-агентов, работающих с репозиторием.

## Обзор проекта

В одном репозитории живут **три проекта с разными тулчейнами** — не путать их команды и зависимости.

1. **Корень репозитория** — статический сайт `skaz-kray.ru` («Сказочный Край», поселение родовых поместий) на **Astro 7**. Мигрирован с WordPress, собирается в `dist/` и деплоится на **Vercel** (git push → автодеплой).
2. **`residents-v2/`** — **активная разработка**: Node.js/Express/TypeScript + Prisma + Supabase (PostgreSQL), серверлесс-приложение на **Vercel**. Актуальная версия «раздела для жителей» (API под `/api/*`, кроны, Telegram/MAX боты).
3. **`residents/`** — **легаси, заморожено**: PHP 8.3 приложение (namespace `SkazResidents\`), прежняя версия раздела жителей. Прод-сервер `abconsult` уничтожен хостером (ноябрь 2026), код нигде не выкладывается. Сохранён как источник истины для миграции в `residents-v2/` и для прогона phpunit в CI.

---

## Технологии

### Astro-сайт (корень)

| Что | Значение |
|---|---|
| Фреймворк | Astro `^7.3.5` (Node ≥ 22.12 локально и на Vercel) |
| Тип сборки | статическая (`output: static` по умолчанию) |
| Интеграции | `@astrojs/sitemap`, `@astrojs/rss` |
| Шрифты | `@fontsource/pt-sans`, `@fontsource/pt-serif` |
| Контент | коллекции `pages` и `posts` (Content Layer, `glob`-загрузчики) |
| CMS | Decap CMS (две точки входа в `public/`) |
| Dev-зависимости | `gray-matter`, `@wordpress/autop`, `sharp` — нужны только скриптам в `scripts/` |

### Раздел жителей v2 (`residents-v2/`) — **активный**

| Что | Значение |
|---|---|
| Язык / версия | TypeScript ≥ 5, Node ≥ 22 |
| Фреймворк | Express 4 (экспортируется как default export), serverless-http на Vercel |
| ORM | Prisma Client (схема в `prisma/schema.prisma`) |
| БД | Supabase (PostgreSQL), `prisma db push` для наката (файловых миграций нет) |
| Тесты | пока нет; typecheck/build прогоняются вручную перед пушем |
| Деплой | Vercel (отдельный проект `prj_WoXL6uVfHebCDRqpt8dQt7xfdtO9`), конфиг `residents-v2/vercel.json` |

### Раздел жителей (`residents/`) — **легаси, заморожено**

| Что | Значение |
|---|---|
| Язык / версия | PHP ≥ 8.3, `declare(strict_types=1)` |
| Фреймворк | отсутствует — собственный MVC (фронт-контроллер + `Router` на regex-маршрутах) |
| Автозагрузка | PSR-4: `SkazResidents\` → `src/`, `SkazResidents\Tests\` → `tests/` |
| Тесты | PHPUnit `^11` (dev-зависимость), гонятся в CI на SQLite in-memory |
| Прод-БД | **не используется** (была MySQL, сервер уничтожен) |
| Тестовая БД | SQLite in-memory (`tests/schema.sqlite.sql`) |
| Зависимости | только PHP, внешних пакетов в `require` нет |

---

## Структура каталогов

```
├── astro.config.mjs        # site, trailingSlash, format, фильтр sitemap
├── package.json            # только dev/build/preview, сторонних npm-скриптов нет
├── src/                    # Astro-часть
│   ├── content.config.ts   # схемы коллекций pages / posts
│   ├── content/{pages,posts}/   # markdown-контент
│   ├── pages/              # [...slug].astro, index, kontakty, 404, feed.xml.ts
│   ├── components/         # Header, Footer, PostCard, Gallery, Slider, TelegramMiniApp…
│   ├── layouts/Base.astro  # SEO/OG, inline-скрипт скрытия битых картинок
│   ├── data/               # categories.js, nav.js, home.js
│   ├── lib/utils.js        # ruDate, postSlug, excerptFrom, firstImage
│   └── styles/
├── public/                 # статика: admin/, editor/, fonts/, images/, cms-tg-image.js, robots.txt
├── scripts/                # node-утилиты (см. «Полезные команды»)
├── residents/              # PHP-приложение (легаси, заморожено)
├── residents-v2/           # Express/TS/Prisma API (активный бэкенд)
│   ├── api/                # Vercel catch-all entry (api/[...path].ts)
│   ├── src/
│   │   ├── server.ts       # Express app (default export)
│   │   ├── routes/         # маршруты 1:1 с PHP-оригиналом
│   │   ├── middleware/     # auth, csrf, redact
│   │   └── lib/            # утилиты
│   ├── prisma/
│   │   └── schema.prisma   # схема БД (повторяет MySQL-легаси)
│   ├── vercel.json         # конфиг Vercel (кроны, rewrites, headers)
│   └── package.json        # скрипты: dev, build, typecheck, db:push
├── server/tg-media/        # серверная часть хостинга картинок в Telegram (историческая)
├── docs/                   # документация и дизайн-спеки
├── dist/                   # выход статической сборки (не править руками)
└── .worktrees/moi-dela/    # git worktree отдельной ветки
```

---

## Сборка и запуск

### Astro-сайт (в корне)

```bash
npm install          # установка зависимостей
npm run dev          # локальный дев-сервер
npm run build        # статическая сборка в dist/
npm run preview      # предпросмотр собранного
npm run check        # astro check — типизация шаблонов (smoke-тест)
```

Smoke-тест Astro-части: `npm run check` + `npm run build` — обе команды гоняются в CI (`.github/workflows/ci.yml`) на каждый push/PR. Локально перед пушем достаточно `npm run build`.

### Скрипты-утилиты (запускать напрямую через node, не через npm)

```bash
node scripts/gen-decap-config.mjs    # перегенерировать public/admin/config.yml
node scripts/gen-editor-config.mjs   # перегенерировать public/editor/config.yml
node scripts/convert-content.mjs     # импорт/конвертация WP-контента в src/content
node scripts/optimize-images.mjs     # ужатие public/images/ на месте (sharp)
node scripts/article-collections.mjs # сборка описания коллекций статей
node scripts/novosti-collection.mjs  # описание коллекции «Новости»
node scripts/announce-post.mjs       # анонс статьи в чат жителей (@SkazKray_bot)
```

**Правка уже опубликованного анонса в Telegram-группе:** `editMessageText` БЕЗ `reply_markup` сбрасывает inline-кнопку «Читать статью на сайте» — Telegram удаляет клавиатуру. Поэтому при редактировании текста надо либо передавать `reply_markup` вместе с текстом в том же вызове `editMessageText`, либо после правки вызвать `editMessageReplyMarkup` с прежней кнопкой. message_id анонса лежит в `.announce-cache.json` (`post-announce:<slug>`).

### Раздел жителей v2 (`residents-v2/`) — **активный бэкенд**

```bash
cd residents-v2
npm install
npm run dev         # tsx watch src/server.ts (локальный API на :3000)
npm run build       # prisma generate && tsc → dist/
npm run typecheck   # tsc --noEmit — основная проверка типов
npm run db:push     # применить схему Prisma к Supabase (требует DATABASE_URL в .env)
```

**Секреты** — `.env` по образцу `.env.example`:
- `DATABASE_URL` (Prisma → Supabase, pooler порт 5432, `?sslmode=require&connection_limit=1&pool_timeout=10`)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_SECRET` (читается при вызове, не при импорте)
- `SMTP_*`, токены ботов Telegram/MAX, `BASE_URL`

### Раздел жителей PHP (`residents/`) — **легаси, не деплоить**

Локально PHP нет — composer/phpunit выполняются **только в CI** (GitHub Actions, Ubuntu, PHP 8.3, SQLite in-memory).
Инструкции в `residents/CLAUDE.md` и `residents/deploy/` описывают уже несуществующий сервер `abconsult` — **не выполнять**.

```bash
# Только в CI (или любом окружении с PHP 8.3):
cd residents
composer install --no-interaction
vendor/bin/phpunit
vendor/bin/phpunit --filter <ИмяТеста>
```

---

## Деплой (Vercel)

| Проект | Конфиг | Триггер |
|---|---|---|
| **Astro-сайт** (корень) | `vercel.json` (`framework: astro`, `outputDirectory: dist`) | Push в `main` |
| **residents-v2** | `residents-v2/vercel.json` (`buildCommand: prisma generate && tsc`, кроны) | Push в `main` (отдельный Vercel-проект) |

**Проксирование API** из корня в `residents-v2` (корневой `vercel.json`):
```json
"rewrites": [
  { "source": "/api/(.*)", "destination": "https://residents-v2.vercel.app/api/$1" },
  { "source": "/tg-media/(.*)", "destination": "https://residents-v2.vercel.app/api/tg-media/$1" }
]
```

**Кроны `residents-v2`** (в `residents-v2/vercel.json`):
- `/api/council/cron/duty-advance` — каждую понедельник 18:00 (смена дежурного)
- `/api/council/cron/meeting-notify` — ежедневно 06:00 (напоминания о заседаниях)

---

## Правила разработки

### Общие

- Язык интерфейса, контента, комментариев и сообщений — **русский**. В коде встречаются русские комментарии, объясняющие «зачем»; слаги маршрутов — транслит (`/poselenie/vhod`, `/sovet/zadachi`).
- Перед правкой нетривиальных решений читайте `docs/superpowers/specs/` и `docs/superpowers/plans/` — там первоисточник контекста по фичам (логин редактора v2, раздел жителей, бюджет совета, PWA). Часть планов написана до переезда на Vercel/Supabase — учитывать дату.
- Не откатывайте чужие изменения без явного запроса. Не пушьте без указания.

### Astro-сайт (корень)

- **Не менять** `format: 'directory'`, `trailingSlash: 'always'` и `site` в `astro.config.mjs` — они сохраняют WP-style URL (`/pravila/` → `pravila/index.html`), старые ссылки уже расшарены.
- **Слаг не менять.** `postSlug()` в `src/lib/utils.js` возвращает уже ASCII-слаги без изменений: URL постов 2013–2016 годов зафиксированы, их трансформация ломает внешние ссылки и SEO.
- **Роутинг** почти целиком генерирует `src/pages/[...slug].astro` через `getStaticPaths`. При добавлении типа страниц правьте его, а не создавайте отдельные маршруты.
- **SEO/OG** только в `src/layouts/Base.astro`: `og:image` всегда абсолютный, превью = обложка → первое фото тела → логотип. Там же inline-скрипт, **прячущий битые картинки** (в постах 2013–2016 ~сотня мёртвых WP-ссылок) и интеграция Telegram Mini App.
- **Даты** в схемах контента коэрсятся через `dateAsString` в `"YYYY-MM-DD HH:mm:ss"` — обход особенности datetime-виджета Decap, пишущего дату без кавычек. Не упрощать до `z.coerce.date()`.
- **CMS-конфиги генерируемые:** `public/admin/config.yml` и `public/editor/config.yml` править нельзя — только генераторы в `scripts/`, затем перегенерировать и закоммитить. При добавлении рубрики: `src/data/categories.js` → регенерация обоих конфигов.
- **Публичные страницы** `/dnevniki-pomestiy/` и `/yarmarka/` рендерит PHP-приложение через `templates/public/layout.php` и `site-mirror.css` (копия собранного CSS сайта). Меню там захардкожено в `site_header.php` / `site_footer.php` и **синхронизируется вручную** при правке `src/data/nav.js`.
- Комментарии в `scripts/` и конфиге sitemap — ценный контекст, не удалять.

### Раздел жителей v2 (`residents-v2/`) — активная разработка

- **Архитектура**: Express app в `src/server.ts` (default export) → Vercel catch-all `api/[...path].ts`. Роуты в `src/routes/*` — 1:1 с контроллерами PHP-оригинала.
- **Слои**: `routes/` (HTTP), `lib/` (утилиты/БД), `middleware/` (auth, csrf, redact), Prisma Client для БД.
- **Авторизация**: JWT в куке (`token`), middleware `requireAuth` / `requireAdmin` / `requireEditor` в `middleware/auth.ts`. Роли: `resident` | `editor` | `admin` (admin ⊃ editor).
- **Подсистема «Совет»** (`routes/council/*`) — обособлена: заседания, повестка (agenda), бюджет/книга расходов (ledger), задачи, Telegram-бот (webhook), своя авторизация. Не подмешивать логику в общие роуты.
- **CSRF** обязателен на всех POST (`middleware/csrf.ts`).
- **БД**: схема в `prisma/schema.prisma`, накат `prisma db push` (нет файловых миграций). Новые таблицы/колонки — править схему, затем `db:push`.
- **Секреты** — только в Vercel Environment Variables и локальном `.env` (не в git). `JWT_SECRET` читается лениво при вызове.

### Раздел жителей PHP (`residents/`) — легаси

- **Не трогать** без явной необходимости (миграция в v2, критический баг в CI).
- Слои не смешивать: `Controller/` — HTTP, `Repository/` — SQL, `Service/` — бизнес-логика, `templates/` — вывод.
- Все маршруты в `residents/public/index.php`. Новый контроллер → регистрация там же.
- Подсистема «Совет» (`Controller/Council/`) обособлена: своя авторизация (`CouncilAuth`), таблица `council_members`, email независим от `families`.
- Миграции: новый `config/<имя>.sql` + строка в конец `config/migrations.txt`. Дублировать схему в `tests/schema.sqlite.sql`.
- Секреты — в `config/config.php` (вне git) и `.env`. Никогда не коммитить.

---

## Тестирование

- **Astro-сайт**: автотестов нет. Smoke-тест: `npm run check` (типизация шаблонов) + `npm run build`; ручной просмотр — `npm run preview`. Обе команды в CI.
- **residents-v2**: тестов нет. Перед пушем: `npm run typecheck` + `npm run build`. Дымовая проверка — `npm run dev` (register → 200, 401, 404, health).
- **residents (PHP)**: PHPUnit в CI (`.github/workflows/ci.yml`) — PHP 8.3, composer install, SQLite in-memory, без секретов. Локально PHP нет — CI единственный способ прогнать. Тесты по образцу `residents/tests/` (SQLite, `tests/bootstrap.php`).
- **CI** (`.github/workflows/ci.yml`): на каждый push/PR параллельно:
  1. `residents: phpunit` (легаси, регрессия)
  2. `astro: check + build` (статика)

---

## Ключевые файлы

| Путь | Назначение |
|---|---|
| `CLAUDE.md` | Сжатая инструкция для агентов: команды и подводные камни (актуальна) |
| `.github/workflows/ci.yml` | CI: phpunit (residents legacy) + `astro check`/`astro build` |
| `astro.config.mjs` | Домен, формат URL, фильтр sitemap |
| `src/content.config.ts` | Схемы коллекций `pages` / `posts` |
| `src/pages/[...slug].astro` | Генератор всех страниц, постов, рубрик и redirect-заглушек |
| `src/layouts/Base.astro` | SEO/OG, скрытие битых картинок, Telegram Mini App |
| `src/data/categories.js` | Зеркало WP-таксономии (id/slug/parent) — источник для CMS-конфигов |
| `src/data/nav.js` | Меню шапки и подвала (URL в стиле WP) |
| `src/lib/utils.js` | `ruDate`, `postSlug`, `excerptFrom`, `firstImage` |
| `vercel.json` (корень) | Деплой Astro-сайта + rewrites на residents-v2 API |
| `residents-v2/vercel.json` | Деплой API, кроны, CORS headers |
| `residents-v2/prisma/schema.prisma` | Схема БД (Supabase/PostgreSQL) |
| `residents-v2/src/server.ts` | Express app (default export) — точка входа API |
| `residents-v2/src/routes/` | Маршруты API (auth, cabinet, diary, council, tg, max…) |
| `residents/public/index.php` | Фронт-контроллер PHP-легаси (реестр всех маршрутов) |
| `residents/config/migrations.txt` | Порядок наката SQL-миграций (история) |
| `residents/tests/schema.sqlite.sql` | Схема БД для тестов (обязательна к актуализации) |
| `docs/superpowers/{plans,specs}/` | Планы и дизайн-спеки крупных фич |
| `docs/kak-obnovit-prevyu-ssylki.md`, `docs/kak-snyat-kadry-dlya-rolika.md` | Инструкции для редактора |

---

## Интеграции и внешние сервисы

- **Telegram**: бот `@SkazKray_bot` — Mini App для входа жителей (`/poselenie/tg`) и совета (`/sovet`), гейт по членству в группе, webhook с `X-Telegram-Bot-Api-Secret-Token`, оповещения о задачах и уровне воды; приватный канал «Skaz-Kray Media» — хостинг фото через `/tg-media/<file_id>.jpg` (проксируется на `residents-v2`).
- **MAX**: мини-приложение по адресу `https://skaz-kray.ru/max` (проверяется подпись `initData`), гейт — членство в группе жителей MAX.
- **Decap CMS**: `public/admin/` (OAuth через GitHub) и `public/editor/` (вход по паролю на сервере, без GitHub-аккаунта).
- **Google Docs** — ссылки на документы совета (плейсхолдеры `PLACEHOLDER-*` в `src/CouncilData.php`).
- **Внешний источник** `shebsh-water-level.vercel.app` — данные об уровне воды в р. Шебш (запросы с сервера, история своя).
- **Supabase (PostgreSQL)** — БД для `residents-v2` (pooler порт 5432, session mode, лимит 15 сессий → `connection_limit=1` в `DATABASE_URL`).
- **Vercel** — хостинг обоих живых проектов (статика + serverless API).

---

## Глоссарий

| Термин | Значение |
|---|---|
| Поместье / хозяйство | Участок и семья-владелец, сущность `households` / `families` |
| Совет (Попечительский совет) | Отдельная подсистема `/sovet/` со своими аккаунтами (`council_members`) |
| Хозяйство (`household`) | Единица доступа жителя; совладельцы добавляются заявкой |
| Ledger | Книга расходов/бюджет совета |
| Agenda | Повестка заседания совета |
| Ярмарка | Публичная страница `/yarmarka/` (исторически PHP, в v2 — API) + маркетплейс в приложении |
| `abconsult` | **ИСТОРИЧЕСКИ**: бывший прод-сервер `root@31.128.43.151`, уничтожен ноябрь 2026 |
| `residents-v2` | Vercel project `prj_WoXL6uVfHebCDRqpt8dQt7xfdtO9` (API жителей/совета) |