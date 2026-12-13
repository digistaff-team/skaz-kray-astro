/**
 * Decap CMS → GitHub OAuth: шаг 1 — редирект на GitHub.
 * Секреты: GITHUB_OAUTH_CLIENT_ID, GITHUB_OAUTH_CLIENT_SECRET (Vercel env).
 * Callback URL в GitHub OAuth App: https://www.skaz-kray.ru/oauth/callback
 */
export default function handler(req, res) {
  const clientId = process.env.GITHUB_OAUTH_CLIENT_ID;
  if (!clientId) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('GITHUB_OAUTH_CLIENT_ID не задан в переменных окружения Vercel.');
    return;
  }

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const redirectUri = `${proto}://${host}/oauth/callback`;

  const scope = 'repo';
  const url =
    'https://github.com/login/oauth/authorize' +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent(scope)}`;

  res.statusCode = 302;
  res.setHeader('Location', url);
  res.end();
}
