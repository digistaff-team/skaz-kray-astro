# Восстановление Telegram Mini App: вход на /poselenie/tg/

## Context

Ссылка `t.me/SkazKray_bot/app` ведёт на Web App URL `https://skaz-kray.ru/poselenie/tg` — страницу PHP-портала, которая проверяла initData и пускала только членов группы жителей. Сервер abconsult уничтожен (ноябрь 2026), в Astro-сайте и vercel.json под `/poselenie/*` ничего нет → сейчас 404. Бэкенд v2 (`residents-v2`) имеет только заглушку `GET /api/tg/login` без крипто-проверки (и с багом: GET body всегда пуст → всегда 400).

Цель: житель снова открывает ссылку → страница входа на Astro-сайте → API проверяет подпись initData и членство в группе → выдаёт сессию → редирект на заглушку `/poselenie/`.

**Решения пользователя:** полный порт (вход + гейт по группе + страницы entry/gate); после входа — заглушка `/poselenie/`; новые TG-аккаунты сразу `active/resident` (как легаси); дыру `/api/max/login` чинить в этом же заходе.

**Архитектура:** два Vercel-проекта (статический Astro-сайт + API residents-v2), сейчас соединены только CORS. План: same-origin rewrite `/api/*` → хост API в корневом `vercel.json`, чтобы страница звала `fetch('/api/tg/login')` без CORS и проблем с cookie.

⚠️ **Auth = высокий риск по правилам проекта → human review обязателен перед выкладкой.**

---

## Шаг 0 — боевой хост API (read-only, первым)

Проект Vercel: `residents-v2` (id `prj_WoXL6uVfHebCDRqpt8dQt7xfdtO9`, из `.vercel/repo.json`). Кандидат `https://residents-v2.vercel.app` — **проверить** (`curl https://residents-v2.vercel.app/api/health`); в этой среде сеть сейчас лежит, при недоступности — зафиксировать «хост не верифицирован» и оставить явный плейсхолдер в `vercel.json` для подтверждения при деплое. Хост используется ровно в одном месте — rewrite из Шага F.

## Шаг A — `residents-v2/src/lib/telegram.ts` (новый)

Порт из `residents/src/TelegramWebApp.php`, `residents/src/TelegramSubscription.php`, `TgAuthController::decodeStartParam`:

1. **`verifyInitData(initData, botToken, opts?)`** → `{id, firstName, lastName, username} | null`
   - Парс query-строки вручную, `decodeURIComponent` на пару (не `URLSearchParams` — `+` превращается в пробел и ломает HMAC); `+` → пробел, как PHP `urldecode`.
   - `secret = HMAC_SHA256(key="WebAppData", msg=botToken)` (binary), `computed = hex(HMAC_SHA256(data_check_string, secret))`, сравнение через `timingSafeEqual`.
   - data_check_string: все поля кроме `hash`, отсортированные `k=v`, склеенные `\n`; вариант `opts.allowSignatureVariant` — дополнительно исключает `signature` (Telegram).
   - `auth_date > 0`, возраст ≤ 86400с, будущее ≤ 300с; `user` JSON обязан иметь `id`; `id` возвращается **строкой**.
2. **`chatMemberStatus(telegramId, botToken, chatId)`** → `'subscribed'|'not_subscribed'|'error'`: `fetch` getChatMember c `AbortSignal.timeout(10000)`; `member|administrator|creator` = subscribed; любой сбой/env отсутствует → `'error'` (**fail-closed**, как легаси).
3. **`decodeStartParam(startParam, fallback='/poselenie/')`**: base64url, путь обязан начинаться с `/poselenie/`, иначе fallback (защита от open-redirect; fallback `/poselenie/app` → `/poselenie/`, т.к. app в v2 нет).

Env читать **в момент вызова**, не на уровне модуля (урок Vercel: module-level `!` → undefined).

## Шаг B — `residents-v2/src/lib/max.ts` (новый)

Порт `residents/src/MaxWebApp.php` + `MaxSubscription.php`: переиспользовать `verifyInitData` (`allowSignatureVariant:false`, MAX без `signature`), `maxChatMemberStatus` → `GET https://botapi.max.ru/chats/{id}/members?user_ids=…` с `Authorization: <token>`, 10с, fail-closed.

## Шаг C — переписать `residents-v2/src/routes/tg.ts`

Убрать module-level чтения env. Эндпоинты:

1. **`POST /login`** (заменить сломанный GET; тело JSON **или** form-urlencoded — оба парсера уже смонтированы в `server.ts`, legacy-кодировка работает бесплатно):
   - `verifyInitData(req.body.initData, SKAZKRAY_BOT_TOKEN)` → null ⇒ **401** `{ok:false, reason:'invalid'}`;
   - `redirect = decodeStartParam(req.body.startapp)` (fallback `/poselenie/`);
   - `chatMemberStatus(...)` ≠ subscribed ⇒ **200** `{ok:false, reason:'not_subscribed'|'error'}`;
   - upsert по `telegramId` (Prisma `BigInt(id)`; гонка P2002 → повторный find); создание: `email: tg<id>@telegram.local`, случайный bcrypt-хэш (см. `src/lib/crypto.ts`), имя из `first_name+last_name` / `@username` / `'Житель'`, **`status:'active'`, `role:'resident'`, `approvedAt: now`** (порт `FamilyRepository::createTelegramFamily`); синхронизация `telegramUsername` при изменении;
   - `family.status === 'blocked'` ⇒ 200 `{ok:false, reason:'blocked'}`;
   - `signToken({familyId,email,role})`; `res.cookie('token', …, {httpOnly, secure: prod, sameSite:'lax', maxAge: 7d, **path:'/'**})` — path обязателен, иначе cookie не уйдёт за пределы `/api/tg`; **200** `{ok:true, token, redirect}`.
   - Контракт легаси: 401 только для неверной подписи; остальные причины — HTTP 200.
2. **`GET /session`** (новый): `requireAuth` → `{ok:true}` — поддержка legacy-шортката «уже вошёл».
3. **`GET /gate`** (заменить плейсхолдер `POST /gate`): `requireAuth` → по `telegramId` семьи `chatMemberStatus` → `{inGroup}` (error ⇒ false).
4. `POST /webhook` — не трогать, кроме переноса чтения `WEBHOOK_SECRET` в момент вызова.

## Шаг D — починить `residents-v2/src/routes/max.ts` (дыра)

`POST /login` сейчас выдаёт JWT `familyId:0, role:'resident'` любому. Зеркало `MaxAuthController::login`: verify (`SKAZKRAY_MAX_BOT_TOKEN`, 401 invalid) → гейт fail-closed (`SKAZKRAY_MAX_GROUP_CHAT_ID`) → upsert по `maxUserId` (`max<id>@max.local`, active/resident/approvedAt) → blocked → cookie + `{ok:true, token, redirect}`. `GET /gate` — requireAuth-проверка по `maxUserId`; удалить бесполезный `GET /`. ⚠️ Локальный `.env` содержит плейсхолдер `SKAZKRAY_MAX_GROUP_CHAT_ID` — до установки реального id гейт будет всегда «не в группе» (как и в легаси); проверить prod-значение на Шаге 0.

## Шаг E — тесты и конфиг (residents-v2)

- **`src/lib/telegram.test.ts`** — порт фикстур `residents/tests/TelegramWebAppTest.php` (`makeInitData()`): валидный / неверный токен / подделка `user` / просроченный `auth_date` / из будущего / вариант с `signature` / пустые входы + тесты `decodeStartParam` (валидный `/poselenie/x`, `https://evil`, мусор → fallback).
- `package.json`: `"test": "node --import tsx --test src/lib/telegram.test.ts"` — **без новых зависимостей** (tsx уже есть). CI не трогаем (CI — только Astro check+build и PHP).
- `.env.example`: добавить `SKAZKRAY_GROUP_LINK` (ссылка-инвайт для gate-экрана).

## Шаг F — корневой `vercel.json` (same-origin API)

Добавить первым в `rewrites`:
```json
{ "source": "/api/(.*)", "destination": "https://<RESIDENTS_V2_HOST>/api/$1" }
```
Коллизий нет (статики под `/api/*` нет). Fallback (документировать, не реализовывать): если внешние rewrites недоступны — CORS-путь уже объявлен в `residents-v2/vercel.json`, тогда клиенту обязательны `credentials:'include'` + Bearer (cookie `SameSite=Lax` cross-site не уйдёт).

## Шаг G — Astro-страницы (новые, паттерн `src/pages/kontakty.astro`, `<Base noindex>`)

1. **`src/pages/poselenie/index.astro`** — заглушка «Вы вошли. Кабинет в разработке.» → `/poselenie/index.html` = `/poselenie/`. Коллизий нет (проверено: ни один permalink не начинается с `/poselenie/`).
2. **`src/pages/poselenie/tg.astro`** — страница входа; inline `<script is:inline>`, порт `residents/src/templates/tg/entry.php` + хелперы `residents/public/assets/tg-webapp.js`:
   - `launchInitData()`: чтение `#tgWebAppData=` / `?tgWebAppData=` regex'ом + `decodeURIComponent` (не URLSearchParams), кэш в `sessionStorage['skazTgInitData']` (паритет с легаси для ре-логина);
   - `startParam()` — порядок источников из `tg-webapp.js`; клиентский `decodeStartParam` с guard `/poselenie/`, fallback `/poselenie/`;
   - **шорткат**: `GET /api/tg/session` (cookie + Bearer из `sessionStorage['skazV2Token']`) → 200 ⇒ `location.replace(decode(startParam))` сразу, без ожидания SDK;
   - иначе `ensure(cb)` (загрузка SDK с 8с таймаутом, только внутри Telegram — порт `SkazTg.ensure`); нет initData → «Откройте портал через бота @SkazKray_bot»;
   - `fetch('/api/tg/login', {method:'POST', JSON {initData, startapp}, credentials:'include'})` → парсим `r.json()` **независимо от статуса**: `ok` → сохранить token в `sessionStorage['skazV2Token']` → `askWriteAccess` (порты, once per device, 6с) → `location.replace(redirect)`; `not_subscribed` → `/poselenie/tg/gate/`; `error`/сеть → `/poselenie/tg/gate/?reason=error`; `blocked` → текст на странице. Все переходы — `location.replace`.
   - Статус-строка + `<noscript>`; только CSS-классы сайта (не `res-*` из легаси-шаблонов).
3. **`src/pages/poselenie/tg/gate.astro`** — порт `gate.php`: reason из `Astro.url.searchParams` (`error` ⇒ «не удалось проверить», иначе «вступите в группу»); ссылка-инвайт из `import.meta.env.PUBLIC_SKAZKRAY_GROUP_LINK` (прятать, если пусто/`CHANGE_ME` — как легаси); кнопка «Проверить снова» → `/poselenie/tg/`; `openTelegramLink` через `ensure`. Сосуществование `tg.astro` + `tg/gate.astro` корректно (`tg/index.html` и `tg/gate/index.html`).

## Шаг H — `src/components/TelegramMiniApp.astro` (конфликт, обязателен)

Проверено по коду (строки 102–106): глобальный компонент при наличии `startapp` делает ранний `location.replace(startParamPath(wa))` и увёл бы жителя со страницы входа **до логина**. Добавить guard:

```js
var p = window.location.pathname.replace(/\/+$/, "");
var isEntryPage = p === "/poselenie/tg" || p === "/poselenie/tg/gate";
if (early && !isEntryPage && early !== window.location.pathname) { … replace; return; }
```

Гонку таймингов не рассчитывать — pathname-guard детерминирован. Остальное поведение (ready/expand/BackButton) не менять.

## Изменения конфигурации / env

| Где | Переменная | Примечание |
|---|---|---|
| Vercel residents-v2 | `SKAZKRAY_BOT_TOKEN`, `SKAZKRAY_GROUP_CHAT_ID` (-1001580770653) | проверить наличие в prod |
| Vercel residents-v2 | `SKAZKRAY_MAX_BOT_TOKEN`, `SKAZKRAY_MAX_GROUP_CHAT_ID` | локально плейсхолдер — нужен реальный, иначе MAX-гейт всегда закрыт |
| Vercel residents-v2 | `JWT_SECRET`, `BASE_URL` | уже используются |
| Vercel сайт (build) | `PUBLIC_SKAZKRAY_GROUP_LINK` | инвайт для gate-экрана |
| корневой `vercel.json` | rewrite `/api/(.*)` | единственное место с хостом API (Шаг 0) |

## Risk notes

- Fail-closed гейт: недоступный api.telegram.org блокирует входы — намеренно (паритет с легаси); локально сеть может не доставать → тестировать крипто отдельно, гейт — на задеплоенном.
- Самые вероятные баги: BigInt↔Number по `telegramId`, гонка P2002 при первом входе, path cookie, пропуск Шага H.
- Legacy-значения `startapp` могут вести на ещё несуществующие страницы v2 (404 после входа) — вне объёма, prefix-guard ограничивает blast radius.
- `/api/tg/login` больше не существует в старом виде — клиент наш, паритет на уровне sessionStorage-ключей.

## Verification (команды обязательны, с выводом)

```bash
cd residents-v2 && npm run typecheck && npm run build && npm test

npm run dev   # локально
curl -i -X POST http://localhost:3001/api/tg/login -H 'Content-Type: application/json' -d '{"initData":"junk"}'
# → 401 {"ok":false,"reason":"invalid"}
# валидная initData, подписанная локальным токеном из .env (fixture из тестов):
# → 200 {"ok":true,...} если api.telegram.org достижим,
#    иначе 200 {"ok":false,"reason":"error"} — доказывает: подпись прошла, гейт закрыт fail-closed
# неверный токен подписи → 401; body пуст → 401

cd .. && npm run check && npm run build
# в dist/ обязаны появиться: poselenie/index.html, poselenie/tg/index.html, poselenie/tg/gate/index.html
```

После деплоя обоих проектов: `curl https://skaz-kray.ru/api/health` (rewrite), `curl -i -X POST https://skaz-kray.ru/api/tg/login …` → 401, затем сквозной тест в Telegram: участник группы / не-участник / blocked-аккаунт.

**UI-изменения — ручная проверка с перечнем** (правило проекта): открыть страницы `/poselenie/`, `/poselenie/tg/`, `/poselenie/tg/gate/?reason=error` локально и на Vercel.

## Ручные шаги пользователя

1. **BotFather**: `/mybots` → SkazKray_bot → Web App URL → `https://skaz-kray.ru/poselenie/tg/` (со слешем — `trailingSlash: always`); заодно посмотреть текущий Menu Button URL.
2. Выставить `PUBLIC_SKAZKRAY_GROUP_LINK` (проект сайта) и проверить `SKAZKRAY_GROUP_CHAT_ID` / `SKAZKRAY_MAX_GROUP_CHAT_ID` в env residents-v2.
3. **Human review auth-кода** (шаги A–D) до/после мержа — по правилам проекта.

## Критичные файлы

- `residents-v2/src/lib/telegram.ts` (новый) — порт `residents/src/TelegramWebApp.php` + `TelegramSubscription.php`
- `residents-v2/src/lib/max.ts` (новый) — порт `MaxWebApp.php` + `MaxSubscription.php`
- `residents-v2/src/routes/tg.ts` (переписать), `residents-v2/src/routes/max.ts` (починить дыру)
- `src/pages/poselenie/tg.astro`, `src/pages/poselenie/tg/gate.astro`, `src/pages/poselenie/index.astro` (новые)
- `src/components/TelegramMiniApp.astro` (guard раннего редиректа)
- `vercel.json` (rewrite `/api/*`)
- `residents-v2/src/lib/telegram.test.ts`, `residents-v2/package.json` (test script), `residents-v2/.env.example`
