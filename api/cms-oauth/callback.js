/**
 * Decap CMS → GitHub OAuth: шаг 2 — обмен code на token и postMessage в opener.
 * Формат сообщения — официальный для Decap/Netlify CMS github backend.
 */
async function exchangeCode(code, redirectUri) {
  const clientId = process.env.GITHUB_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('GITHUB_OAUTH_CLIENT_ID / GITHUB_OAUTH_CLIENT_SECRET не заданы');
  }

  const resp = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });

  const data = await resp.json();
  if (data.error || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Нет access_token');
  }
  return data.access_token;
}

function htmlPage(scriptBody) {
  return `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8" /><title>Вход…</title></head>
<body>
<p>Завершение входа…</p>
<script>
${scriptBody}
</script>
</body>
</html>`;
}

export default async function handler(req, res) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const origin = `${proto}://${host}`;
  const redirectUri = `${origin}/oauth/callback`;

  const url = new URL(req.url, origin);
  const code = url.searchParams.get('code');
  const oauthError = url.searchParams.get('error');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  if (oauthError) {
    const desc = url.searchParams.get('error_description') || oauthError;
    res.statusCode = 400;
    res.end(
      htmlPage(
        `const msg = 'authorization:github:error:' + ${JSON.stringify(JSON.stringify({ error: desc }))};
if (window.opener) { window.opener.postMessage(msg, ${JSON.stringify(origin)}); window.close(); }
else { document.body.textContent = 'Ошибка OAuth: ' + ${JSON.stringify(desc)}; }`
      )
    );
    return;
  }

  if (!code) {
    res.statusCode = 400;
    res.end(htmlPage(`document.body.textContent = 'Нет параметра code';`));
    return;
  }

  try {
    const token = await exchangeCode(code, redirectUri);
    const payload = JSON.stringify({ token, provider: 'github' });
    res.statusCode = 200;
    res.end(
      htmlPage(
        `const msg = 'authorization:github:success:' + ${JSON.stringify(payload)};
const receive = function (e) {
  if (e.origin !== ${JSON.stringify(origin)}) return;
  if (e.data === 'authorizing:github' && window.opener) {
    window.opener.postMessage(msg, e.origin);
  }
};
window.addEventListener('message', receive, false);
if (window.opener) {
  window.opener.postMessage(msg, ${JSON.stringify(origin)});
  setTimeout(function () { window.close(); }, 500);
} else {
  document.body.textContent = 'Токен получен. Можно закрыть окно.';
}`
      )
    );
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    res.statusCode = 500;
    res.end(
      htmlPage(
        `const msg = 'authorization:github:error:' + ${JSON.stringify(JSON.stringify({ error: message }))};
if (window.opener) { window.opener.postMessage(msg, ${JSON.stringify(origin)}); }
document.body.textContent = 'Ошибка: ' + ${JSON.stringify(message)};`
      )
    );
  }
}
