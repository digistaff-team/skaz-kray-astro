// Клиентские помощники раздела /sovet — порт того, что в легаси делали
// View::e / Flash / Csrf-редиректы на сервере. Статика их вынуждена
// повторять на клиенте: API отвечает JSON, а не редиректом со Flash.

/** Экранирование как View::e (легаси передавало текст в шаблоны).
 *  Entity-сущности склеены конкатенацией: цельный '<' в исходнике
 *  декодируется в символ ещё до записи, и esc превращался бы в пустышку. */
const AMP = '&' + 'amp;';
const LT = '&' + 'lt;';
const GT = '&' + 'gt;';
const QUOT = '&' + 'quot;';
const ESC_MAP = { '&': AMP, '<': LT, '>': GT, '"': QUOT };
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ESC_MAP[c]);
}

const STORAGE_KEY = 'sovetToken';

/**
 * Базовый URL API жителей/совета. Ходим напрямую на residents-v2.vercel.app,
 * а не через прокси skaz-kray.ru/api/*: Vercel на apex-домене даёт 308 на
 * www.skaz-kray.ru, браузер при этом теряет Authorization (и куки), и API
 * отвечает 401 — повестка по диплинку из Telegram не открывалась.
 * CORS на residents-v2 разрешает skaz-kray.ru, www и localhost (см. server.ts).
 */
export const API_BASE = 'https://residents-v2.vercel.app';

/** Относительный /api/... → абсолютный URL прямого API; абсолютный не трогаем. */
export function apiUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  return API_BASE + url;
}

/** Сохранить токен совета (login, TG, claim). */
export function setToken(token) {
  try { localStorage.setItem(STORAGE_KEY, token); } catch (e) {}
}

/** Удалить токен совета (logout). */
export function clearToken() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
}

/** Получить токен совета из localStorage. */
export function getToken() {
  try { return localStorage.getItem(STORAGE_KEY) || ''; } catch (e) { return ''; }
}

/**
 * Сохранить целевой путь раздела Совета перед уходом на вход (диплинк из бота,
 * напр. /sovet/povestka): после логина вернём человека туда же, а не на главную.
 * Без этого повестка по ссылке из Telegram не открывалась: 401 → вход → /sovet/.
 */
export function saveSovetRedirect(path) {
  try {
    var p = path || window.location.pathname;
    if (p && (p === '/sovet' || p.indexOf('/sovet/') === 0) && p.indexOf('/sovet/vhod') !== 0) {
      sessionStorage.setItem('sovetRedirect', p);
    }
  } catch (e) {}
}

/** Забрать (и очистить) сохранённый целевой путь; только внутренний /sovet. */
export function takeSovetRedirect() {
  try {
    var p = sessionStorage.getItem('sovetRedirect') || '';
    sessionStorage.removeItem('sovetRedirect');
    if (p && (p === '/sovet' || p.indexOf('/sovet/') === 0) && p.indexOf('//') !== 0) return p;
  } catch (e) {}
  return '';
}

/** Одноразовое сообщение на следующей странице — аналог Flash-сессии. */
export function flash(type, msg) {
  try { sessionStorage.setItem('sovetFlash', JSON.stringify({ type: type, msg: msg })); } catch (e) {}
}

/**
 * fetch-обёртка API совета.
 *
 * Идём напрямую на residents-v2.vercel.app (см. API_BASE): через прокси
 * skaz-kray.ru запрос сначала уходит в 308-редирект apex → www и теряет
 * и куки, и Authorization. Токен — JWT из localStorage (login/TG возвращают
 * его в JSON, сервер дополнительно ставит httpOnly-куку для прямых вызовов),
 * шлётся заголовком Authorization: Bearer, который принимает requireCouncil.
 * 401 — сессии нет, как requireLogin() в легаси: на экран входа.
 */
export function api(url, opts) {
  opts = opts || {};
  opts.cache = 'no-store';
  var token = getToken();
  opts.headers = Object.assign({}, opts.headers || {});
  if (token) {
    opts.headers['Authorization'] = 'Bearer ' + token;
  } else {
    delete opts.headers['Authorization'];
  }
  // credentials 'omit' — явно не шлём свои куки на прокси (они там и так
  // не дойдут); Bearer-токен идёт в заголовке.
  opts.credentials = 'omit';
  if (opts.body !== undefined && !(opts.body instanceof FormData)) {
    opts.headers['Content-Type'] = 'application/json';
  }
  return fetch(apiUrl(url), opts).then(function (r) {
    if (r.status === 401) {
      saveSovetRedirect();
      window.location.replace('/sovet/vhod/');
      return Promise.reject({ auth: true });
    }
    return r.json().catch(function () { return {}; }).then(function (data) {
      return { status: r.status, ok: r.ok, data: data };
    });
  });
}

/** POST JSON-ом (тело уже объект — как форма-партал в легаси). */
export function post(url, body) {
  return api(url, { method: 'POST', body: JSON.stringify(body || {}) });
}

/**
 * Успешное действие: сообщение + переход — как Flash::set + header('Location').
 * flash переживает редирект через sessionStorage (одноразовый, читается в лэйауте).
 */
export function done(redirect, type, msg) {
  flash(type || 'success', msg || '');
  window.location.href = redirect;
}

/** Текст ошибки API: сервер отдаёт {error}, поля формы — {fields:{...}}. */
export function failText(res) {
  if (res && res.data) {
    if (res.data.error) return res.data.error;
    if (res.data.fields) {
      var keys = Object.keys(res.data.fields);
      if (keys.length) return res.data.fields[keys[0]];
    }
  }
  return 'Ошибка. Попробуйте ещё раз.';
}