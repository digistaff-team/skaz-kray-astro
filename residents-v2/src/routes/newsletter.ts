import { Router } from 'express';
import crypto from 'crypto';
import dns from 'dns';
import { requireAuth, requireEditor, requireAdmin, AuthRequest } from '../middleware/auth';
import { db } from '../lib/db';
import { sendMailHtml } from '../lib/mailer';

/**
 * E-mail рассылка анонсов статей — отдельная подсистема от Telegram-рассылки
 * (/api/moderation/broadcast). Адресаты лежат в email_subscribers, их список
 * может не совпадать с families: письма получают и те, кто не заводил аккаунт.
 *
 * Списки (email_lists) — именованные подмножества адресов; имя участника в
 * списке переопределяет общее имя подписчика и попадает в приветствие письма.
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
const MAIL_DOMAIN = String(process.env.SMTP_FROM || process.env.SMTP_USER || '').split('@')[1] || 'skaz-kray.ru';

/** Разрешённые значения лимита писем за один запуск (выбор в админке). */
const SEND_LIMITS = [10, 20, 30, 40, 50, 100, 200];
const DEFAULT_LIMIT = 20;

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

/** Обращение по имени: «Привет, Оля!» или нейтральное, если имя неизвестно. */
function greetingHtml(name: string): string {
  const n = String(name || '').trim();
  if (!n) return '';
  const esc = (s: string) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<tr><td style="font-size:17px;line-height:1.55;padding-bottom:10px">Здравствуйте, ${esc(n)}!</td></tr>`;
}

function greetingText(name: string): string {
  const n = String(name || '').trim();
  return n ? `Здравствуйте, ${n}!\n\n` : '';
}

/** Простой HTML письма: приветствие, заголовок, анонс, кнопка «Читать на сайте», отписка. */
function letterHtml(opts: {
  title: string;
  description: string;
  url: string;
  cover: string;
  unsubscribeUrl: string;
  name?: string;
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
${greetingHtml(opts.name || '')}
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
function letterText(opts: { title: string; description: string; url: string; unsubscribeUrl: string; name?: string }): string {
  return [
    'Сказочный Край',
    '',
    opts.title,
    '',
    greetingText(opts.name || '') + opts.description,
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

/**
 * Hard bounce: адреса больше нет (5xx: user unknown, mailbox not found,
 * no such user, domain not found). Такие адреса помечаем 'bounced' и больше
 * писем не шлём — иначе растёт спам-скор и провайдер режет домен.
 */
function isHardBounce(err: unknown): boolean {
  const text = String(err instanceof Error ? err.message : err || '');
  const code = (err as any)?.responseCode;
  if (code === 550 || code === 551 || code === 552 || code === 553 || code === 554) return true;
  return /user unknown|unknown user|mailbox not found|no such user|no such host|does not exist|recipient rejected|address rejected|invalid recipient|5\.1\.1|5\.1\.0|5\.5\.0|5\.4\.1/i.test(text);
}

/** Soft bounce: временная ошибка — адрес не трогаем, просто считаем failed. */
function isSoftBounce(err: unknown): boolean {
  return !isHardBounce(err);
}

// ======================= СПИСКИ РАССЫЛКИ =======================

// GET /api/newsletter/lists — все списки с числом участников.
router.get('/lists', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const lists = await db.emailList.findMany({
      orderBy: { id: 'asc' },
      include: { _count: { select: { members: true } } },
    });
    res.json({
      lists: lists.map((l) => ({
        id: l.id, name: l.name, createdAt: l.createdAt.toISOString(), count: l._count.members,
      })),
    });
  } catch (err) {
    console.error('Newsletter lists:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/lists {name} — создать список.
router.post('/lists', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'Введите название списка.' });
    const list = await db.emailList.create({ data: { name } });
    res.json({ id: list.id, name: list.name });
  } catch (err) {
    console.error('Newsletter create list:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/lists/:id/rename {name}
router.post('/lists/:id/rename', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const name = String(req.body?.name ?? '').trim().slice(0, 120);
    if (!id || !name) return res.status(400).json({ error: 'Проверьте название.' });
    const list = await db.emailList.update({ where: { id }, data: { name } });
    res.json({ id: list.id, name: list.name });
  } catch (err) {
    console.error('Newsletter rename list:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/lists/:id/delete — удалить список (участники-адреса остаются).
router.post('/lists/:id/delete', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: 'Не указан список.' });
    await db.emailList.delete({ where: { id } }).catch(() => null);
    res.json({ ok: true });
  } catch (err) {
    console.error('Newsletter delete list:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// GET /api/newsletter/lists/:id — участники списка.
router.get('/lists/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const list = id
      ? await db.emailList.findUnique({
          where: { id },
          include: { members: { include: { subscriber: true }, orderBy: { addedAt: 'asc' } } },
        })
      : null;
    if (!list) return res.status(404).json({ error: 'Список не найден.' });
    res.json({
      id: list.id,
      name: list.name,
      members: list.members.map((m) => ({
        subscriberId: m.subscriberId,
        email: m.subscriber.email,
        name: m.name || m.subscriber.name || '',
        status: m.subscriber.status,
      })),
    });
  } catch (err) {
    console.error('Newsletter list:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/lists/:id/members {text} — добавить адреса в список.
// Текст — как в импорте: «email», «Имя <email>», «email, Имя».
// Имя из строки сохраняется в участнике списка (переопределяет имя подписчика).
router.post('/lists/:id/members', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const listId = Number(req.params.id);
    const list = listId ? await db.emailList.findUnique({ where: { id: listId } }) : null;
    if (!list) return res.status(404).json({ error: 'Список не найден.' });
    const text = String(req.body?.text ?? '');
    const out = { added: 0, skipped: 0, invalid: [] as string[] };
    const seen = new Set<string>();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const a = parseAddressLine(line);
      if (!a) {
        out.invalid.push(line.trim().slice(0, 80));
        continue;
      }
      if (seen.has(a.email)) {
        out.skipped++;
        continue;
      }
      seen.add(a.email);
      let sub = await db.emailSubscriber.findUnique({ where: { email: a.email } });
      if (!sub) {
        sub = await db.emailSubscriber.create({
          data: { email: a.email, name: a.name.slice(0, 160), token: newToken(), source: 'list' },
        });
      } else if (a.name && !sub.name) {
        await db.emailSubscriber.update({ where: { id: sub.id }, data: { name: a.name.slice(0, 160) } });
      }
      const exists = await db.emailListMember.findUnique({
        where: { listId_subscriberId: { listId, subscriberId: sub.id } },
      });
      if (exists) {
        if (a.name && !exists.name) {
          await db.emailListMember.update({
            where: { listId_subscriberId: { listId, subscriberId: sub.id } },
            data: { name: a.name.slice(0, 160) },
          });
        }
        out.skipped++;
        continue;
      }
      await db.emailListMember.create({
        data: { listId, subscriberId: sub.id, name: a.name.slice(0, 160) },
      });
      out.added++;
    }
    res.json(out);
  } catch (err) {
    console.error('Newsletter add list members:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/newsletter/lists/:id/members/:subscriberId/remove — убрать адрес из списка.
router.post('/lists/:id/members/:subscriberId/remove', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const listId = Number(req.params.id);
    const subscriberId = Number(req.params.subscriberId);
    await db.emailListMember
      .delete({ where: { listId_subscriberId: { listId, subscriberId } } })
      .catch(() => null);
    res.json({ ok: true });
  } catch (err) {
    console.error('Newsletter remove list member:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ======================= ПОДПИСЧИКИ =======================

// GET /api/newsletter/subscribers — список подписчиков и сводка.
router.get('/subscribers', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const subs = await db.emailSubscriber.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true, email: true, name: true, status: true, source: true,
        createdAt: true, lastSentAt: true, bounceReason: true, bounceAt: true,
      },
    });
    res.json({
      subscribers: subs.map((s) => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
        lastSentAt: s.lastSentAt ? s.lastSentAt.toISOString() : null,
        bounceAt: s.bounceAt ? s.bounceAt.toISOString() : null,
      })),
      counts: {
        total: subs.length,
        subscribed: subs.filter((s) => s.status === 'subscribed').length,
        unsubscribed: subs.filter((s) => s.status === 'unsubscribed').length,
        bounced: subs.filter((s) => s.status === 'bounced').length,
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
      typeof req.body?.status === 'string' && ['subscribed', 'unsubscribed', 'bounced'].includes(req.body.status)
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

// ======================= РАССЫЛКА =======================

// POST /api/newsletter/send
//  {slug, title, description?, subject?, url?, cover?, listId?, limit?, offset?, test?, subscriberId?}
//
// Анонс статьи: заголовок, описание, ссылка и обложка. Пачками: один вызов
// отправляет не больше limit писем (по выбору админа 10..200) и укладывается
// в 24 с. Между письмами случайная пауза 3–10 с — «человеческий» темп, чтобы
// почтовик не принял залп за спам-бот. С test: true — письмо одному адресу.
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
          html: letterHtml({ title, description, url, cover: coverAbs, unsubscribeUrl: unsub, name: sub.name }),
          text: letterText({ title, description, url, unsubscribeUrl: unsub, name: sub.name }),
          headers: { 'List-Unsubscribe': `<${unsub}>` },
        });
        return res.json({ ok: true, test: true, to: sub.email });
      } catch (e) {
        return res.status(502).json({ error: 'Письмо не отправлено: ' + (e instanceof Error ? e.message : String(e)) });
      }
    }

    const listId = Number(req.body?.listId ?? 0);
    const limitRaw = Number(req.body?.limit ?? DEFAULT_LIMIT);
    const limit = SEND_LIMITS.includes(limitRaw) ? limitRaw : DEFAULT_LIMIT;
    // maxTotal — сколько писем всего за один запуск (суточная доза).
    // Если задан, сервер сам обрывает рассылку на этом числе, даже если
    // offset ещё не дошёл до конца списка. 0/не задан — без ограничения.
    const maxTotalRaw = Number(req.body?.maxTotal ?? 0);
    const maxTotal = Number.isFinite(maxTotalRaw) && maxTotalRaw > 0 ? maxTotalRaw : 0;
    const offset = Math.max(0, Number(req.body?.offset) || 0);
    // Сколько писем уже отправлено в этом запуске (клиент передаёт при
    // продолжении партий). Когда processed+already >= maxTotal — стоп.
    const alreadySent = Math.max(0, Number(req.body?.alreadySent ?? 0) || 0);

    // force=true — игнорировать журнал и отправить повторно (осознанное
    // действие админа, например после правки текста письма).
    const force = req.body?.force === true || req.body?.force === 'true';

    // Если выбран список — берём только его участников (имя участника
    // переопределяет имя подписчика). Иначе — все активные подписчики.
    // protect: исключает тех, кому эта статья уже уходила (см. EmailSentLog).
    let recipients: Array<{ id: number; email: string; token: string; name: string }>;
    if (listId) {
      const members = await db.emailListMember.findMany({
        where: {
          listId,
          subscriber: { status: 'subscribed' },
          ...(force ? {} : { subscriber: { sentLogs: { none: { slug } } } }),
        },
        include: { subscriber: true },
        orderBy: { subscriberId: 'asc' },
      });
      recipients = members.map((m) => ({
        id: m.subscriberId,
        email: m.subscriber.email,
        token: m.subscriber.token,
        name: m.name || m.subscriber.name || '',
      }));
    } else {
      const subs = await db.emailSubscriber.findMany({
        where: {
          status: 'subscribed',
          ...(force ? {} : { sentLogs: { none: { slug } } }),
        },
        orderBy: { id: 'asc' },
        select: { id: true, email: true, token: true, name: true },
      });
      recipients = subs;
    }

    // Сколько адресов отсеяно журналом: их уже получали эту статью.
    const allSubscribed = await db.emailSubscriber.count({
      where: listId
        ? { status: 'subscribed', listMembers: { some: { listId } } }
        : { status: 'subscribed' },
    });
    const skippedByLog = Math.max(0, allSubscribed - recipients.length);

    if (!recipients.length) {
      return res.status(400).json({
        error: force
          ? 'Нет адресов для отправки.'
          : 'Все получатели уже получили эту статью. Повторная отправка возможна только с флагом force.',
        skipped: skippedByLog,
      });
    }
    if (offset >= recipients.length) {
      return res.json({ sent: 0, failed: 0, bounced: 0, total: recipients.length, offset, nextOffset: recipients.length, done: true, limit, errors: [] });
    }
    // Дневная доза уже исчерпана — дальше не идём.
    if (maxTotal && alreadySent >= maxTotal) {
      return res.json({
        sent: 0, failed: 0, bounced: 0, total: recipients.length, offset,
        nextOffset: offset, done: true, limit, errors: [],
        stoppedByDaily: true,
        message: `Дневной лимит исчерпан: отправлено ${alreadySent} из ${maxTotal}.`,
      });
    }

    // 24 с при maxDuration 30 с. Пауза 3–10 с задаёт темп; за один вызов
    // успевает уйти примерно 4–8 писем — остальные продолжит следующий offset.
    const deadline = Date.now() + 24000;
    let sent = 0;
    let failed = 0;
    let bounced = 0;
    let processed = 0;
    // Сколько ещё писем осталось до дневной дозы.
    const remainingDaily = maxTotal ? Math.max(0, maxTotal - alreadySent) : Infinity;
    const errors: Array<{ recipient: string; error: string }> = [];
    while (processed < limit && processed < remainingDaily && offset + processed < recipients.length) {
      if (Date.now() >= deadline) break;
      const s = recipients[offset + processed];
      processed++;
      try {
        const unsub = unsubscribeUrl(s.token);
        await sendMailHtml({
          to: s.email,
          subject,
          html: letterHtml({ title, description, url, cover: coverAbs, unsubscribeUrl: unsub, name: s.name }),
          text: letterText({ title, description, url, unsubscribeUrl: unsub, name: s.name }),
          headers: { 'List-Unsubscribe': `<${unsub}>` },
        });
        sent++;
        // Журнал отправки + lastSentAt: пара (адрес, статья) больше не
        // пройдёт отбор — защита от дублей при повторном запуске.
        await db.$transaction([
          db.emailSubscriber.update({ where: { id: s.id }, data: { lastSentAt: new Date() } }),
          db.emailSentLog.upsert({
            where: { subscriberId_slug: { subscriberId: s.id, slug } },
            create: { subscriberId: s.id, slug },
            update: { sentAt: new Date() },
          }),
        ]).catch(() => {});
      } catch (e) {
        failed++;
        const msg = e instanceof Error ? e.message : String(e);
        if (isHardBounce(e)) {
          // Адреса нет — помечаем и больше писем туда не шлём.
          bounced++;
          await db.emailSubscriber
            .update({
              where: { id: s.id },
              data: { status: 'bounced', bounceReason: msg.slice(0, 500), bounceAt: new Date() },
            })
            .catch(() => {});
        }
        if (errors.length < 5) errors.push({ recipient: s.email, error: msg });
      }
      // Пауза после письма — только если ещё есть что отправлять в этом вызове.
      const more = processed < limit && processed < remainingDaily && offset + processed < recipients.length && Date.now() < deadline;
      if (more) await new Promise((r) => setTimeout(r, 3000 + Math.floor(Math.random() * 7000)));
    }

    const nextOffset = offset + processed;
    const stoppedByDaily = maxTotal > 0 && alreadySent + processed >= maxTotal && nextOffset < recipients.length;
    const done = nextOffset >= recipients.length || stoppedByDaily;

    // Журнал — одна запись на партию с итогом, когда дошли до конца списка.
    if (done) {
      await db.emailBroadcast
        .create({ data: { subject, bodyHtml: description.slice(0, 20000), total: recipients.length, sent, failed, slug } })
        .catch((e) => console.error('email_broadcasts:', e instanceof Error ? e.message : String(e)));
    }

    res.json({
      sent,
      failed,
      bounced,
      skipped: skippedByLog,
      total: recipients.length,
      offset,
      nextOffset,
      done,
      stoppedByDaily,
      limit,
      maxTotal,
      errors,
      message: stoppedByDaily
        ? `Отправлено ${sent} писем — дневной лимит ${maxTotal} достигнут. Продолжите завтра: те же настройки, оставшиеся получатели не повторятся.`
        : 'E-mail рассылка: отправлено ' + sent + ' из ' + recipients.length + (done ? '.' : ', продолжение нужно.'),
    });
  } catch (err) {
    console.error('Newsletter send:', err);
    res.status(500).json({ error: 'Ошибка рассылки' });
  }
});

// ======================= ДИАГНОСТИКА =======================

/** Проверка SPF/DKIM/DMARC по DNS для домена отправки. */
async function checkMailDns(domain: string): Promise<{
  spf: { ok: boolean; records: string[] };
  dmarc: { ok: boolean; records: string[] };
  dkim: { ok: boolean; records: string[] };
}> {
  const resolvers = ['8.8.8.8', '1.1.1.1'];
  const resolver = new dns.promises.Resolver();
  resolver.setServers(resolvers);
  const txt = async (name: string): Promise<string[]> => {
    try {
      const rows = await resolver.resolveTxt(name);
      return rows.map((r) => r.join(''));
    } catch {
      return [];
    }
  };
  const spfAll = await txt(domain);
  const spf = spfAll.filter((r) => r.toLowerCase().startsWith('v=spf1'));

  const dmarcAll = await txt(`_dmarc.${domain}`);
  const dmarc = dmarcAll.filter((r) => r.toLowerCase().startsWith('v=dmarc1'));

  // DKIM: общие селекторы почтовиков (в т.ч. Beget — mail/bget).
  // Beget использует селекторы mail/bget на доменах beget.ru/beget.com.
  const selectors = ['mail', 'bget', 'default', 'dkim', 's1', 's2', 'selector1', 'selector2', 'k1', 'beget'];
  const dkim: string[] = [];
  // Сначала ищем DKIM на самом домене.
  for (const sel of selectors) {
    const rows = await txt(`${sel}._domainkey.${domain}`);
    for (const r of rows) {
      if (/v=DKIM1/i.test(r)) dkim.push(`${sel}: ${r.slice(0, 120)}`);
    }
  }
  // Если не нашли — проверяем DKIM на доменах почтового провайдера (Beget).
  if (dkim.length === 0) {
    const providerDomains = ['beget.ru', 'beget.com'];
    for (const pd of providerDomains) {
      for (const sel of selectors) {
        const rows = await txt(`${sel}._domainkey.${pd}`);
        for (const r of rows) {
          if (/v=DKIM1/i.test(r)) dkim.push(`${sel}@${pd}: ${r.slice(0, 120)}`);
        }
      }
    }
  }
  return {
    spf: { ok: spf.length > 0, records: spf },
    dmarc: { ok: dmarc.length > 0, records: dmarc },
    dkim: { ok: dkim.length > 0, records: dkim },
  };
}

// GET /api/newsletter/health — проверка SMTP-подключения + SPF/DKIM/DMARC.
router.get('/health', requireAdmin, async (_req: AuthRequest, res) => {
  let smtpOk = false;
  let smtpError = '';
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
    smtpOk = true;
  } catch (err) {
    smtpError = err instanceof Error ? (err.message || String(err)) : String(err);
  }

  let dnsCheck: Awaited<ReturnType<typeof checkMailDns>> | null = null;
  try {
    dnsCheck = await checkMailDns(MAIL_DOMAIN);
  } catch {
    dnsCheck = null;
  }

  const ok = smtpOk && !!dnsCheck && dnsCheck.spf.ok && dnsCheck.dmarc.ok && dnsCheck.dkim.ok;
  res.status(ok ? 200 : 502).json({
    ok,
    host: process.env.SMTP_HOST,
    user: process.env.SMTP_USER,
    smtp: { ok: smtpOk, error: smtpError || undefined },
    domain: MAIL_DOMAIN,
    dns: dnsCheck,
    // Рекомендации, если что-то не настроено.
    hints: buildDnsHints(MAIL_DOMAIN, dnsCheck),
  });
});

/** Подсказки по настройке отсутствующих DNS-записей. */
function buildDnsHints(
  domain: string,
  dns: Awaited<ReturnType<typeof checkMailDns>> | null,
): string[] {
  const hints: string[] = [];
  if (!dns) return hints;
  if (!dns.spf.ok) hints.push(`Добавьте SPF: TXT-запись ${domain} → v=spf1 include:beget.com ~all`);
  if (!dns.dmarc.ok) hints.push(`Добавьте DMARC: TXT-запись _dmarc.${domain} → v=DMARC1; p=none; rua=mailto:postmaster@${domain}`);
  if (!dns.dkim.ok) hints.push('DKIM: в панели Beget включите подпись DKIM для домена (создаст запись у провайдера)');
  return hints;
}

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
