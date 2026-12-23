import { Router } from 'express';
import crypto from 'crypto';
import { requireAuth, requireEditor, requireAdmin, AuthRequest } from '../middleware/auth';
import { db } from '../lib/db';
import { sendMailHtml } from '../lib/mailer';

/**
 * E-mail рассылка анонсов статей — отдельная подсистема от Telegram-рассылки
 * (/api/moderation/broadcast). Адресаты лежат в email_subscribers, их список
 * может не совпадать с families: письма получают и те, кто не заводил аккаунт.
 *
 * Отправка идёт пачками, как и в Telegram: один serverless-вызов укладывается
 * в бюджет времени, клиент повторяет запрос с offset, пока done=false.
 * Порядок адресатов стабилен (orderBy id), поэтому offset не даёт дублей.
 */
const router = Router();

// Публичная отписка регистрируется ДО auth-мидлварей: остальные ручки
// требуют авторизацию и роль admin.

// GET /api/newsletter/unsubscribe?t=token — отписаться по ссылке из письма.
router.get('/unsubscribe', async (req, res) => {
  try {
    const token = String(req.query?.t || '').trim();
    if (!token) return res.status(400).json({ error: 'Не указан токен отписки.' });
    const sub = await db.emailSubscriber.findUnique({ where: { token } });
    if (!sub) return res.status(404).json({ error: 'Ссылка отписки недействительна.' });
    if (sub.status !== 'unsubscribed') {
      await db.emailSubscriber.update({ where: { id: sub.id }, data: { status: 'unsubscribed' } });
    }
    res.json({ ok: true, email: sub.email, status: 'unsubscribed' });
  } catch (err) {
    console.error('Newsletter unsubscribe:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

router.use(requireAuth);
router.use(requireEditor);

const SITE = (process.env.BASE_URL || 'https://skaz-kray.ru').replace(/\/+$/, '');

/** 32 hex-символа — токен отписки в ссылке письма. */
function newToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

/** Нормализация адреса: обрезаем, нижний регистр, отбрасываем мусор. */
function normEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

/** Один адрес в строке списка: «email», «Имя <email>» или «email, Имя». */
function parseAddressLine(line: string): { email: string; name: string } | null {
  const s = line.trim().replace(/^[-*•\d.)\s]+/, '');
  if (!s) return null;
  const angle = s.match(/^(.*?)\s*<([^<>]+)>/);
  if (angle) {
    const email = normEmail(angle[2]);
    if (!isEmail(email)) return null;
    return { email, name: angle[1].trim().replace(/^["']|["']$/g, '') };
  }
  const comma = s.match(/^([^,;]+)[,;]\s*(.+)$/);
  if (comma) {
    const email = normEmail(comma[1]);
    if (isEmail(email)) return { email, name: comma[2].trim() };
    const email2 = normEmail(comma[2]);
    if (isEmail(email2)) return { email: email2, name: comma[1].trim() };
    return null;
  }
  const email = normEmail(s);
  if (!isEmail(email)) return null;
  return { email, name: '' };
}

/** Простой HTML письма: заголовок, анонс, кнопка «Читать на сайте», отписка. */
function letterHtml(opts: {
  title: string;
  description: string;
  url: string;
  cover: string;
  unsubscribeUrl: string;
}): string {
  const esc = (s: string) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const cover = opts.cover
    ? `<tr><td style="padding:0 0 20px"><a href="${esc(opts.url)}"><img src="${esc(opts.cover)}" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border-radius:10px" /></a></td></tr>`
    : '';
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f3f5f2;font-family:Georgia,'Times New Roman',serif;color:#1f2a22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:14px;padding:28px">
<tr><td style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#7a8a7f;padding-bottom:14px">Сказочный Край</td></tr>
${cover}
<tr><td style="font-size:26px;line-height:1.25;font-weight:700;padding-bottom:12px">${esc(opts.title)}</td></tr>
<tr><td style="font-size:17px;line-height:1.55;padding-bottom:22px">${esc(opts.description)}</td></tr>
<tr><td style="padding-bottom:26px"><a href="${esc(opts.url)}" style="display:inline-block;background:#2f6b4f;color:#ffffff;text-decoration:none;font-size:16px;padding:13px 22px;border-radius:8px">Читать статью на сайте</a></td></tr>
<tr><td style="border-top:1px solid #e3e8e3;padding-top:16px;font-size:13px;line-height:1.5;color:#7a8a7f">Вы получили это письмо, потому что подписаны на рассылку новостей «Сказочного Края».<br /><a href="${esc(opts.unsubscribeUrl)}" style="color:#7a8a7f">Отписаться</a></td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** Текстовая альтернатива письма (без HTML-разметки). */
function letterText(opts: { title: string; description: string; url: string; unsubscribeUrl: string }): string {
  return [
    'Сказочный Край',
    '',
    opts.title,
    '',
    opts.description,
    '',
    `Читать на сайте: ${opts.url}`,
    '',
    '---',
    `Отписаться от рассылки: ${opts.unsubscribeUrl}`,
  ].join('\n');
}

function unsubscribeUrl(token: string): string {
  return `${SITE}/email-otpiska/?t=${encodeURIComponent(token)}`;
}

// ---------- Публичная отписка (без авторизации) ----------


// GET /api/newsletter/subscribers — список подписчиков и сводка.
router.get('/subscribers', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const subs = await db.emailSubscriber.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, email: true, name: true, status: true, source: true, createdAt: true, lastSentAt: true },
    });
    res.json({
      subscribers: subs.map((s) => ({ ...s, createdAt: s.createdAt.toISOString(), lastSentAt: s.lastSentAt ? s.lastSentAt.toISOString() : null })),
      counts: {
        total: subs.length,
        subscribed: subs.filter((s) => s.status === 'subscribed').length,
        unsubscribed: subs.filter((s) => s.status === 'unsubscribed').length,
      },
    });
  } catch (err) {
    console.error('Newsletter subscribers:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/subscribers/import {text} — импорт списка адресов.
// По одному в строке; «Имя <email>» и «email, Имя» тоже понимаем.
// Повторный импорт не создаёт дублей: адрес уже существующий пропускается.
router.post('/subscribers/import', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const text = String(req.body?.text ?? '');
    const lines = text.split(/\r?\n/);
    const parsed = { added: 0, skipped: 0, invalid: [] as string[] };
    const seen = new Set<string>();
    for (const line of lines) {
      if (!line.trim()) continue;
      const a = parseAddressLine(line);
      if (!a) {
        parsed.invalid.push(line.trim().slice(0, 80));
        continue;
      }
      if (seen.has(a.email)) {
        parsed.skipped++;
        continue;
      }
      seen.add(a.email);
      const existing = await db.emailSubscriber.findUnique({ where: { email: a.email } });
      if (existing) {
        // Если адрес был отписан и его снова занесли в список — считаем подпиской.
        if (existing.status !== 'subscribed') {
          await db.emailSubscriber.update({ where: { id: existing.id }, data: { status: 'subscribed' } });
        }
        parsed.skipped++;
        continue;
      }
      await db.emailSubscriber.create({
        data: { email: a.email, name: a.name.slice(0, 160), token: newToken(), source: 'import' },
      });
      parsed.added++;
    }
    res.json(parsed);
  } catch (err) {
    console.error('Newsletter import:', err);
    res.status(500).json({ error: 'Ошибка импорта' });
  }
});

// POST /api/newsletter/subscribers/:id/toggle {status?} — включить/выключить подписку.
router.post('/subscribers/:id/toggle', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const sub = id ? await db.emailSubscriber.findUnique({ where: { id } }) : null;
    if (!sub) return res.status(404).json({ error: 'Подписчик не найден.' });
    const next =
      typeof req.body?.status === 'string' && ['subscribed', 'unsubscribed'].includes(req.body.status)
        ? req.body.status
        : sub.status === 'subscribed'
          ? 'unsubscribed'
          : 'subscribed';
    const updated = await db.emailSubscriber.update({ where: { id: sub.id }, data: { status: next } });
    res.json({ id: updated.id, status: updated.status });
  } catch (err) {
    console.error('Newsletter toggle:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/subscribers/delete {ids} — удалить выбранные адреса.
router.post('/subscribers/delete', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter((n: number) => Number.isFinite(n)) : [];
    if (!ids.length) return res.status(400).json({ error: 'Не выбраны адреса для удаления.' });
    const r = await db.emailSubscriber.deleteMany({ where: { id: { in: ids } } });
    res.json({ deleted: r.count });
  } catch (err) {
    console.error('Newsletter delete:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/send {slug, title, description?, subject?, url?, cover?, offset?, test?}
//
// Анонс статьи: заголовок, описание, ссылка и обложка. Пачками, как Telegram:
// deadline 24 с, клиент повторяет с offset. С test: true — письмо уходит
// только одному адресу из поля to (проверка шаблона до рассылки по списку).
//
    // Метаданные статьи приходят с клиента: файлы контента живут в корне
    // репозитория Astro и в сборку residents-v2 не попадают.
router.post('/send', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const slug = String(req.body?.slug ?? '').trim();
    if (!slug) return res.status(400).json({ error: 'Не указана статья.' });

    const title = String(req.body?.title ?? '').trim() || slug;
    const description = (String(req.body?.description ?? '').trim()
      || String(req.body?.excerpt ?? '').trim());
    const subject = String(req.body?.subject ?? '').trim() || title;
    const url = String(req.body?.url ?? '').trim() || `${SITE}/${slug}/`;
    const cover = String(req.body?.cover ?? '').trim();
    const coverAbs = cover ? (cover.startsWith('http') ? cover : `${SITE}${cover.startsWith('/') ? '' : '/'}${cover}`) : '';
    const subscriberId = Number(req.body?.subscriberId ?? 0);

    // Тестовая отправка одному адресу — до рассылки по всему списку.
    if (req.body?.test) {
      const sub = subscriberId ? await db.emailSubscriber.findUnique({ where: { id: subscriberId } }) : null;
      if (!sub) return res.status(400).json({ error: 'Выберите адрес в списке для теста.' });
      try {
        const unsub = unsubscribeUrl(sub.token);
        await sendMailHtml({
          to: sub.email,
          subject: `[тест] ${subject}`,
          html: letterHtml({ title, description, url, cover: coverAbs, unsubscribeUrl: unsub }),
          text: letterText({ title, description, url, unsubscribeUrl: unsub }),
          headers: { 'List-Unsubscribe': `<${unsub}>` },
        });
        return res.json({ ok: true, test: true, to: sub.email });
      } catch (e) {
        return res.status(502).json({ error: 'Письмо не отправлено: ' + (e instanceof Error ? e.message : String(e)) });
      }
    }

    const offset = Math.max(0, Number(req.body?.offset) || 0);
    const subs = await db.emailSubscriber.findMany({
      where: { status: 'subscribed' },
      orderBy: { id: 'asc' },
      select: { id: true, email: true, token: true },
    });
    if (!subs.length) return res.status(400).json({ error: 'Нет подписчиков с активной подпиской.' });
    if (offset >= subs.length) {
      return res.json({ sent: 0, failed: 0, total: subs.length, offset, nextOffset: subs.length, done: true, errors: [] });
    }

    // 24 с при maxDuration 30 с; SMTP-письмо ~0.3–0.5 с, пауза 50 мс держит
    // темп ниже лимитов почтовика и не даёт упереться в релез-лимиты провайдера.
    const deadline = Date.now() + 24000;
    let sent = 0;
    let failed = 0;
    let processed = 0;
    const errors: Array<{ recipient: string; error: string }> = [];
    for (let i = offset; i < subs.length; i++) {
      if (Date.now() >= deadline) break;
      const s = subs[i];
      processed++;
      try {
        const unsub = unsubscribeUrl(s.token);
        await sendMailHtml({
          to: s.email,
          subject,
          html: letterHtml({ title, description, url, cover: coverAbs, unsubscribeUrl: unsub }),
          text: letterText({ title, description, url, unsubscribeUrl: unsub }),
          headers: { 'List-Unsubscribe': `<${unsub}>` },
        });
        sent++;
        await db.emailSubscriber.update({ where: { id: s.id }, data: { lastSentAt: new Date() } }).catch(() => {});
      } catch (e) {
        failed++;
        if (errors.length < 5) errors.push({ recipient: s.email, error: e instanceof Error ? e.message : String(e) });
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    const nextOffset = offset + processed;
    const done = nextOffset >= subs.length;

    // Журнал — одна запись на партию с итогом, когда дошли до конца списка.
    if (done) {
      await db.emailBroadcast
        .create({ data: { subject, bodyHtml: description.slice(0, 20000), total: subs.length, sent, failed, slug } })
        .catch((e) => console.error('email_broadcasts:', e instanceof Error ? e.message : String(e)));
    }

    res.json({
      sent,
      failed,
      total: subs.length,
      offset,
      nextOffset,
      done,
      errors,
      message: 'E-mail рассылка: отправлено ' + sent + ' из ' + subs.length + (done ? '.' : ', продолжение нужно.'),
    });
  } catch (err) {
    console.error('Newsletter send:', err);
    res.status(500).json({ error: 'Ошибка рассылки' });
  }
});

// GET /api/newsletter/health — проверка SMTP-подключения (для отладки в админке).
router.get('/health', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const nodemailer = await import('nodemailer');
    const t = nodemailer.default.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      ...(process.env.SMTP_SERVERNAME ? { tls: { servername: process.env.SMTP_SERVERNAME } } : {}),
    });
    await t.verify();
    res.json({ ok: true, host: process.env.SMTP_HOST, user: process.env.SMTP_USER });
  } catch (err) {
    res.status(502).json({
      ok: false,
      host: process.env.SMTP_HOST,
      error: err instanceof Error ? (err.message || String(err)) : String(err),
    });
  }
});

// GET /api/newsletter/broadcasts — последние рассылки (журнал).
router.get('/broadcasts', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.emailBroadcast.findMany({ orderBy: { id: 'desc' }, take: 20 });
    res.json({
      broadcasts: rows.map((b) => ({
        id: b.id, subject: b.subject, slug: b.slug, total: b.total, sent: b.sent, failed: b.failed,
        createdAt: b.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Newsletter broadcasts:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

export { router as newsletterRoutes };
