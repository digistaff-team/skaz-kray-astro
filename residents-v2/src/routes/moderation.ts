import { Router } from 'express';
import crypto from 'crypto';
import { requireAuth, requireEditor, requireAdmin, AuthRequest } from '../middleware/auth';
import { db } from '../lib/db';
import { hashPassword } from '../lib/crypto';
import { SECTION_LIST } from '../lib/sections';
import { sendMail } from '../lib/mailer';
import { notifyFamily } from '../lib/notify';
import { TelegramBot } from '../lib/telegramBot';
import { sendMaxChatMessage } from '../lib/max';

/**
 * Админ-панель портала жителей — порт residents/src/Controller/ModerationController.php
 * и BroadcastController.php:
 *   • очередь модерации (заявки семей, записи дневников, товары ярмарки);
 *   • сброс пароля семье (пароль генерируется и показывается один раз);
 *   • включение/выключение разделов приложения (только admin);
 *   • массовая рассылка в Telegram со списками адресатов (только admin).
 *
 * Решения дублируют легаси: редактор не может трогать аккаунты редакторов и
 * администраторов (Auth::canManageAccount), почта и Telegram-уведомление уходят
 * автору, причины отказа передаются как есть.
 */
const router = Router();

router.use(requireAuth);
router.use(requireEditor);

/** Легаси Auth::canManageAccount: editor не управляет равными и старшими. */
function canManageAccount(actorRole: string, targetRole: string): boolean {
  return actorRole === 'admin' || !['editor', 'admin'].includes(targetRole);
}

/** 18 hex-символов (~72 бита) — как bin2hex(random_bytes(9)) в легаси. */
function generatePassword(): string {
  return crypto.randomBytes(9).toString('hex');
}

/** Простое письмо: экранируем текст и переносим строки в <br>. */
function mailBody(text: string): string {
  const esc = text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string);
  return '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">' +
    esc.replace(/\n/g, '<br>') + '</div>';
}

/** Уведомление автору: Telegram + почта, не задерживая ответ. */
function notifyOwner(
  family: { email: string; id: number },
  lines: string[],
  mailSubject: string,
  mailText: string,
  path?: string,
): void {
  void notifyFamily(family.id, lines, path).catch(() => {});
  void sendMail(family.email, mailSubject, mailBody(mailText)).catch((err) => {
    console.error('moderation mail:', err instanceof Error ? err.message : String(err));
  });
}

/** Фото карточек одним запросом на тип (без N+1), как withImages() в легаси. */
async function imagesFor(ownerType: 'entry' | 'product', ids: number[]) {
  if (!ids.length) return new Map<number, Array<{ id: number; path: string }>>();
  const rows = await db.image.findMany({
    where: { ownerType, ownerId: { in: ids } },
    orderBy: [{ sort: 'asc' }, { id: 'asc' }],
    select: { id: true, ownerId: true, path: true },
  });
  const map = new Map<number, Array<{ id: number; path: string }>>();
  for (const r of rows) {
    const list = map.get(r.ownerId) ?? [];
    list.push({ id: r.id, path: r.path });
    map.set(r.ownerId, list);
  }
  return map;
}

// ── Очередь модерации ────────────────────────────────────────────────────────

// GET /api/moderation — всё для страницы: очередь, фото, семьи для сброса пароля.
router.get('/', async (req: AuthRequest, res) => {
  try {
    const [families, entries, products, activeFamilies] = await Promise.all([
      db.family.findMany({
        where: { status: 'pending' },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, email: true, createdAt: true },
      }),
      db.diaryEntry.findMany({
        where: { status: 'pending' },
        orderBy: { createdAt: 'asc' },
        include: { family: { select: { name: true } } },
      }),
      db.product.findMany({
        where: { status: 'pending' },
        orderBy: { createdAt: 'asc' },
        include: { family: { select: { name: true } } },
      }),
      db.family.findMany({
        where: { status: 'active' },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, email: true, role: true },
      }),
    ]);

    const [entryImages, productImages] = await Promise.all([
      imagesFor('entry', entries.map((e) => e.id)),
      imagesFor('product', products.map((p) => p.id)),
    ]);

    res.json({
      me: { role: req.user!.role },
      families,
      entries: entries.map((e) => ({
        id: e.id,
        title: e.title,
        body: e.body,
        createdAt: e.createdAt,
        familyName: e.family?.name ?? '',
        images: entryImages.get(e.id) ?? [],
      })),
      products: products.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        price: p.price,
        unit: p.unit,
        contact: p.contact,
        createdAt: p.createdAt,
        familyName: p.family?.name ?? '',
        images: productImages.get(p.id) ?? [],
      })),
      activeFamilies,
    });
  } catch (err) {
    console.error('Moderation index error:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ── Семьи ────────────────────────────────────────────────────────────────────

// POST /api/moderation/family/approve {familyId}
router.post('/family/approve', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.familyId);
    if (!id) return res.status(400).json({ error: 'Не указана семья' });
    const target = await db.family.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Семья не найдена' });

    const family = await db.family.update({
      where: { id },
      data: { status: 'active', approvedAt: new Date() },
    });
    notifyOwner(
      family,
      ['Заявка одобрена', '', 'Теперь вы можете войти в кабинет жителя.'],
      'Заявка одобрена — Сказочный Край',
      'Здравствуйте!\n\nВаша заявка одобрена. Теперь вы можете войти в кабинет жителя:\n' +
        (process.env.BASE_URL || 'https://skaz-kray.ru') + '/poselenie/vhod/',
      '/poselenie/vhod/',
    );
    res.json({ family });
  } catch (err) {
    console.error('Moderation approve family:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/family/reject {familyId}
router.post('/family/reject', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.familyId);
    if (!id) return res.status(400).json({ error: 'Не указана семья' });
    const target = await db.family.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Семья не найдена' });
    if (!canManageAccount(req.user!.role, target.role)) {
      return res
        .status(403)
        .json({ error: 'Аккаунты редакторов и администраторов может менять только администратор сайта.' });
    }

    const family = await db.family.update({ where: { id }, data: { status: 'blocked' } });
    res.json({ family });
  } catch (err) {
    console.error('Moderation reject family:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/family/reset-password {familyId, newPassword?}
// Без newPassword пароль генерируется и возвращается один раз — как в легаси
// (в списке семей он не хранится, показать больше негде).
router.post('/family/reset-password', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.familyId);
    if (!id) return res.status(400).json({ error: 'Не указана семья' });
    const target = await db.family.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Семья не найдена' });
    if (!canManageAccount(req.user!.role, target.role)) {
      return res
        .status(403)
        .json({ error: 'Аккаунты редакторов и администраторов может менять только администратор сайта.' });
    }

    const given = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (given !== '' && given.length < 8) {
      return res.status(400).json({ error: 'Пароль должен быть не короче 8 символов.' });
    }
    const password = given !== '' ? given : generatePassword();

    await db.family.update({
      where: { id },
      data: { passwordHash: hashPassword(password) },
    });
    res.json({ message: 'Пароль сброшен', password });
  } catch (err) {
    console.error('Moderation reset password:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ── Дневники ─────────────────────────────────────────────────────────────────

// POST /api/moderation/entry/approve {entryId}
router.post('/entry/approve', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.entryId);
    if (!id) return res.status(400).json({ error: 'Не указана запись' });
    const entry = await db.diaryEntry.findUnique({ where: { id }, include: { family: { select: { id: true, email: true } } } });
    if (!entry) return res.status(404).json({ error: 'Запись не найдена' });

    const updated = await db.diaryEntry.update({
      where: { id },
      data: {
        status: 'published',
        publishedAt: new Date(),
        visibility: req.body?.public ? 'public' : 'residents',
      },
    });
    if (entry.family) {
      notifyOwner(
        entry.family,
        ['Запись дневника опубликована', '', '«' + entry.title + '»'],
        'Дневник: запись опубликована — Сказочный Край',
        'Здравствуйте!\n\nВаша запись дневника «' + entry.title + '» опубликована.',
        '/poselenie/dnevniki/' + entry.id,
      );
    }
    res.json(updated);
  } catch (err) {
    console.error('Moderation approve entry:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/entry/reject {entryId, reason}
router.post('/entry/reject', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.entryId);
    if (!id) return res.status(400).json({ error: 'Не указана запись' });
    const entry = await db.diaryEntry.findUnique({ where: { id }, include: { family: { select: { id: true, email: true } } } });
    if (!entry) return res.status(404).json({ error: 'Запись не найдена' });

    const reason = String(req.body?.reason ?? '').trim();
    const updated = await db.diaryEntry.update({
      where: { id },
      data: { status: 'rejected', rejectReason: reason !== '' ? reason : 'Без указания причины' },
    });
    if (entry.family) {
      const lines = ['Запись не прошла проверку', '', '«' + entry.title + '»'];
      if (reason) lines.push('Причина: ' + reason, 'Исправьте и отправьте снова — проверим ещё раз.');
      notifyOwner(
        entry.family,
        lines,
        'Дневник: запись отклонена — Сказочный Край',
        'Здравствуйте!\n\nВаша запись дневника «' + entry.title + '» отклонена.' +
          (reason ? '\nПричина: ' + reason + '\nВы можете исправить и отправить снова в личном кабинете.' : ''),
        '/poselenie/dnevnik/' + entry.id + '/redaktirovat',
      );
    }
    res.json(updated);
  } catch (err) {
    console.error('Moderation reject entry:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ── Товары ярмарки ───────────────────────────────────────────────────────────

// POST /api/moderation/product/approve {productId}
router.post('/product/approve', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.productId);
    if (!id) return res.status(400).json({ error: 'Не указан товар' });
    const product = await db.product.findUnique({ where: { id }, include: { family: { select: { id: true, email: true } } } });
    if (!product) return res.status(404).json({ error: 'Товар не найден' });

    const updated = await db.product.update({
      where: { id },
      data: { status: 'published', publishedAt: new Date() },
    });
    if (product.family) {
      notifyOwner(
        product.family,
        ['Объявление опубликовано', '', '«' + product.title + '»'],
        'Ярмарка: объявление опубликовано — Сказочный Край',
        'Здравствуйте!\n\nВаш товар/услуга «' + product.title + '» опубликован.',
        '/poselenie/yarmarka/' + product.id,
      );
    }
    res.json(updated);
  } catch (err) {
    console.error('Moderation approve product:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/product/reject {productId, reason}
router.post('/product/reject', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.body?.productId);
    if (!id) return res.status(400).json({ error: 'Не указан товар' });
    const product = await db.product.findUnique({ where: { id }, include: { family: { select: { id: true, email: true } } } });
    if (!product) return res.status(404).json({ error: 'Товар не найден' });

    const reason = String(req.body?.reason ?? '').trim();
    const updated = await db.product.update({
      where: { id },
      data: { status: 'rejected', rejectReason: reason !== '' ? reason : 'Без указания причины' },
    });
    if (product.family) {
      const lines = ['Объявление не прошло проверку', '', '«' + product.title + '»'];
      if (reason) lines.push('Причина: ' + reason, 'Исправьте и отправьте снова — проверим ещё раз.');
      notifyOwner(
        product.family,
        lines,
        'Ярмарка: объявление отклонено — Сказочный Край',
        'Здравствуйте!\n\nВаш товар/услуга «' + product.title + '» отклонён.' +
          (reason ? '\nПричина: ' + reason + '\nВы можете исправить и отправить снова в личном кабинете.' : ''),
        '/poselenie/yarmarka/' + product.id + '/redaktirovat',
      );
    }
    res.json(updated);
  } catch (err) {
    console.error('Moderation reject product:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ── Разделы приложения (только admin) ────────────────────────────────────────

// GET /api/moderation/sections — полный список с состоянием вкл/выкл.
router.get('/sections', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.appSection.findMany({ select: { sectionKey: true, enabled: true } });
    const off = new Set(rows.filter((r) => !r.enabled).map((r) => r.sectionKey));
    res.json({
      sections: SECTION_LIST.map((s) => ({ key: s.key, title: s.title, enabled: !off.has(s.key) })),
    });
  } catch (err) {
    console.error('Moderation sections:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/sections/toggle {key, enabled}
router.post('/sections/toggle', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const key = String(req.body?.key ?? '');
    if (!SECTION_LIST.some((s) => s.key === key)) {
      return res.status(400).json({ error: 'Неизвестный раздел' });
    }
    const enabled = Boolean(req.body?.enabled);
    const section = await db.appSection.upsert({
      where: { sectionKey: key },
      update: { enabled },
      create: { sectionKey: key, enabled },
    });
    res.json(section);
  } catch (err) {
    console.error('Moderation toggle section:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ── Рассылка в Telegram (только admin) ───────────────────────────────────────

const BROADCAST_PATH = '/poselenie/moderation/rassylka/';

/**
 * Разрешённые чаты-группы из env (порт config telegram.broadcast_group_chats):
 * SKAZKRAY_BROADCAST_CHATS='[{"chat_id":-100...,"title":"..."}]'.
 * Чужие chat_id из POST игнорируются — добавить можно только известный чат.
 */
function allowedGroupChats(): Array<{ chatId: number; title: string }> {
  const raw = process.env.SKAZKRAY_BROADCAST_CHATS || '';
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((c) => ({ chatId: Number(c?.chat_id), title: String(c?.title ?? '') }))
      .filter((c) => Number.isFinite(c.chatId) && c.chatId !== 0);
  } catch {
    return [];
  }
}

/**
 * Разрешённые MAX-чаты для рассылки: SKAZKRAY_MAX_BROADCAST_CHATS='[{"chat_id":-69...,"title":"..."}]'.
 * Если переменная не задана, но SKAZKRAY_MAX_GROUP_CHAT_ID — числовой chat_id
 * (не invite-код), считаем им «Общий чат СК».
 */
function allowedMaxChats(): Array<{ chatId: number; title: string }> {
  const raw = process.env.SKAZKRAY_MAX_BROADCAST_CHATS || '';
  if (raw) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return arr
          .map((c) => ({ chatId: Number(c?.chat_id), title: String(c?.title ?? '') }))
          .filter((c) => Number.isFinite(c.chatId) && c.chatId !== 0);
      }
    } catch {
      // некорректный JSON — падаем на fallback ниже
    }
  }
  const group = process.env.SKAZKRAY_MAX_GROUP_CHAT_ID || '';
  if (/^-?\d+$/.test(group)) {
    return [{ chatId: Number(group), title: 'Общий чат СК' }];
  }
  return [];
}

async function listSummaries() {
  const lists = await db.broadcastList.findMany({
    orderBy: { id: 'asc' },
    include: { _count: { select: { members: true } } },
  });
  return lists.map((l) => ({ id: l.id, name: l.name, members: l._count.members }));
}

// GET /api/moderation/broadcast — данные формы: получатели, списки, чаты.
router.get('/broadcast', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [targets, lists] = await Promise.all([
      db.family.findMany({
        where: { status: 'active', telegramId: { not: null } },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, telegramId: true },
      }),
      listSummaries(),
    ]);
    res.json({
      targets: targets.map((t) => ({ id: t.id, name: t.name, telegramId: Number(t.telegramId) })),
      lists,
      groupChats: allowedGroupChats(),
      maxChats: allowedMaxChats(),
    });
  } catch (err) {
    console.error('Broadcast index:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/broadcast {text, target, familyId?, listId?, offset?}
//
// Отправка идёт пачками: одному serverless-вызову отведён бюджет времени
// (24 с при maxDuration 30 с). На каждое сообщение Telegram отвечает ~0.3 с,
// поэтому «за один вызов» реально уходит ~70 адресатов, а не 40 из примера
// с отсечкой в 8 с. Клиент (страница рассылки) повторяет запрос с offset =
// nextOffset, пока done=false — так список любой длины дорассылается одним
// нажатием, без ручных повторов и дублей. Порядок адресатов стабилен
// (orderBy id), иначе offset пропускал бы или дублировал получателей.
router.post('/broadcast', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const text = String(req.body?.text ?? '').trim();
    const target = String(req.body?.target ?? 'all');
    const offset = Math.max(0, Number(req.body?.offset) || 0);
    if (text === '') return res.status(400).json({ error: 'Текст рассылки не может быть пустым.' });
    if (text.length > 4000) {
      return res.status(400).json({ error: 'Текст длиннее 4000 символов — Telegram не примет такое сообщение.' });
    }
    if (!['all', 'family', 'list', 'max_chat'].includes(target)) {
      return res.status(400).json({ error: 'Неизвестный получатель рассылки.' });
    }

    // MAX-чат: отдельная платформа (MAX Bot API), получатель один — чат из
    // разрешённого списка (SKAZKRAY_MAX_BROADCAST_CHATS / SKAZKRAY_MAX_GROUP_CHAT_ID).
    if (target === 'max_chat') {
      const maxChatId = Number(req.body?.maxChatId);
      const chat = allowedMaxChats().find((c) => c.chatId === maxChatId);
      if (!chat) {
        return res.status(400).json({ error: 'MAX-чат не найден в списке разрешённых.' });
      }
      const maxToken = process.env.SKAZKRAY_MAX_BOT_TOKEN || '';
      if (!maxToken) {
        return res.status(500).json({ error: 'Токен бота MAX не настроен на сервере.' });
      }
      const messageId = await sendMaxChatMessage(maxToken, String(chat.chatId), text);
      if (!messageId) {
        return res.status(502).json({
          error: 'MAX не принял сообщение — проверьте, что бот в чате и является администратором.',
        });
      }
      return res.json({
        sent: 1, failed: 0, total: 1, offset: 0, nextOffset: 1, done: true, skipped: 0, errors: [],
        message: 'Отправлено в MAX-чат «' + chat.title + '».',
        path: BROADCAST_PATH,
      });
    }

    // Адресат — {chatId, label, familyId}; у чата familyId = null.
    let recipients: Array<{ chatId: string; label: string; familyId: number | null }> = [];
    let skipped = 0; // члены списка без привязанного Telegram / неактивные
    if (target === 'family') {
      const id = Number(req.body?.familyId);
      const family = id ? await db.family.findUnique({ where: { id } }) : null;
      if (!family || family.status !== 'active' || family.telegramId === null) {
        return res.status(400).json({ error: 'У выбранного получателя нет привязанного Telegram.' });
      }
      recipients = [{ chatId: String(family.telegramId), label: family.name, familyId: family.id }];
    } else if (target === 'list') {
      const listId = Number(req.body?.listId);
      if (!listId) return res.status(400).json({ error: 'Не указан список адресатов.' });
      const list = await db.broadcastList.findUnique({
        where: { id: listId },
        include: { members: true },
      });
      if (!list) return res.status(404).json({ error: 'Список не найден.' });
      const familyIds = list.members.filter((m) => m.chatId === null && m.familyId > 0).map((m) => m.familyId);
      const families = familyIds.length
        ? await db.family.findMany({
            where: { id: { in: familyIds }, status: 'active', telegramId: { not: null } },
            orderBy: { id: 'asc' },
          })
        : [];
      skipped = familyIds.length - families.length;
      recipients = [
        ...families.map((f) => ({ chatId: String(f.telegramId), label: f.name, familyId: f.id })),
        ...list.members
          .filter((m) => m.chatId !== null)
          .map((m) => ({ chatId: String(m.chatId), label: m.chatTitle || 'чат', familyId: null })),
      ];
    } else {
      const families = await db.family.findMany({
        where: { status: 'active', telegramId: { not: null } },
        orderBy: { id: 'asc' },
      });
      recipients = families.map((f) => ({ chatId: String(f.telegramId), label: f.name, familyId: f.id }));
    }

    if (!recipients.length) {
      return res.status(400).json({
        error:
          target === 'list'
            ? 'В выбранном списке нет адресатов с привязанным Telegram.'
            : 'Нет получателей с привязанным Telegram.',
      });
    }
    if (offset >= recipients.length) {
      return res.json({
        sent: 0, failed: 0, total: recipients.length, offset, nextOffset: recipients.length,
        done: true, skipped, errors: [], message: 'Все адресаты уже обработаны.', path: BROADCAST_PATH,
      });
    }

    const token = process.env.SKAZKRAY_BOT_TOKEN || '';
    if (!token) return res.status(500).json({ error: 'Токен бота не настроен на сервере.' });

    // 24 с при maxDuration 30 с (vercel.json): запас на холодный старт и
    // запись журнала. Пауза 20 мс держит темп ниже лимита Bot API (~30/сек).
    const deadline = Date.now() + 24000;
    let sent = 0;
    let failed = 0;
    let processed = 0;
    let stopped = false;
    const errors: Array<{ recipient: string; error: string }> = [];
    for (let i = offset; i < recipients.length; i++) {
      if (Date.now() >= deadline) {
        stopped = true;
        break;
      }
      const r = recipients[i];
      const result = await TelegramBot.sendMessageDetailed(token, r.chatId, text);
      processed++;
      if (result.ok) {
        sent++;
        // Журнал исходящих — как TelegramOutbox в легаси: по message_id можно
        // удалить отправленное (кнопка «удалить» на странице рассылки).
        if (result.messageId) {
          await db.telegramMessage
            .create({
              data: {
                chatId: r.chatId,
                messageId: result.messageId,
                familyId: r.familyId,
                context: 'broadcast',
                kind: 'send',
                text: text.slice(0, 500),
              },
            })
            .catch((e) => console.error('broadcast outbox:', e instanceof Error ? e.message : String(e)));
        }
      } else {
        failed++;
        if (errors.length < 5) errors.push({ recipient: r.label, error: result.error ?? 'без описания' });
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    const nextOffset = offset + processed;
    const done = nextOffset >= recipients.length;
    res.json({
      sent,
      failed,
      total: recipients.length,
      offset,
      nextOffset,
      done,
      skipped,
      stopped,
      errors,
      message:
        'Рассылка: отправлено ' + sent + ' из ' + recipients.length +
        (done ? '.' : ', продолжение нужно.'),
      path: BROADCAST_PATH,
    });
  } catch (err) {
    console.error('Broadcast send:', err);
    res.status(500).json({ error: 'Ошибка рассылки' });
  }
});

// POST /api/moderation/broadcast/lists {name}
router.post('/broadcast/lists', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    if (name.length < 2 || name.length > 120) {
      return res.status(400).json({ error: 'Название списка: 2–120 символов.' });
    }
    const list = await db.broadcastList.create({ data: { name } });
    res.json({ list });
  } catch (err) {
    console.error('Broadcast create list:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// GET /api/moderation/broadcast/lists/:id — список с адресатами и чатом.
router.get('/broadcast/lists/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const list = await db.broadcastList.findUnique({
      where: { id },
      include: { members: true },
    });
    if (!list) return res.status(404).json({ error: 'Список не найден' });

    // Семейные адресаты — все члены списка с familyId > 0. Тип адресата
    // определяем по familyId, а не по chatId: служебная строка чата имеет
    // familyId = 0, а NULL/0 в chatId у семей не должен ломать фильтр.
    const familyIds = list.members.filter((m) => m.familyId > 0).map((m) => m.familyId);
    const families = familyIds.length
      ? await db.family.findMany({
          where: { id: { in: familyIds } },
          select: { id: true, name: true, email: true, telegramId: true, status: true },
          orderBy: { name: 'asc' },
        })
      : [];

    // Кого ещё можно добавить: активные семьи с привязанным Telegram,
    // которых в списке нет. Адресаты, подключённые только по email, в
    // рассылку через бота не попадут — поэтому в выборе их не показываем.
    // Исключение — в SQL (notIn) и ещё раз в JS: страница должна показывать
    // только ещё не добавленных, даже если выборка почему-то не сузилась.
    // В подписях показываем канал связи: Telegram ID и (если есть) email.
    const inList = new Set(familyIds);
    const addable = await db.family.findMany({
      where: {
        status: 'active',
        telegramId: { not: null },
        ...(familyIds.length ? { id: { notIn: familyIds } } : {}),
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, email: true, telegramId: true },
    });

    res.json({
      list: { id: list.id, name: list.name },
      members: families.map((f) => ({
        id: f.id,
        name: f.name,
        email: f.email,
        hasTelegram: f.telegramId !== null,
        // ID наружу числом — в таблице адресатов показываем канал подключения.
        telegramId: f.telegramId === null ? null : Number(f.telegramId),
        active: f.status === 'active',
      })),
      chats: list.members
        .filter((m) => m.chatId !== null)
        .map((m) => ({ chatId: Number(m.chatId), title: m.chatTitle || '' })),
      addable: addable
        .filter((f) => !inList.has(f.id))
        .map((f) => ({
          id: f.id,
          name: f.name,
          email: f.email,
          telegramId: Number(f.telegramId),
        })),
      groupChats: allowedGroupChats(),
    });
  } catch (err) {
    console.error('Broadcast list detail:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/broadcast/lists/:id {action, ...}
router.post('/broadcast/lists/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const list = await db.broadcastList.findUnique({ where: { id } });
    if (!list) return res.status(404).json({ error: 'Список не найден' });

    const action = String(req.body?.action ?? '');

    if (action === 'rename') {
      const name = String(req.body?.name ?? '').trim();
      if (name.length < 2 || name.length > 120) {
        return res.status(400).json({ error: 'Название списка: 2–120 символов.' });
      }
      const updated = await db.broadcastList.update({ where: { id }, data: { name } });
      return res.json({ list: updated });
    }

    if (action === 'delete') {
      await db.broadcastList.delete({ where: { id } });
      return res.json({ message: 'Список удалён' });
    }

    if (action === 'add') {
      let familyId = Number(req.body?.familyId);
      const who = String(req.body?.who ?? '').trim();
      // По свободному вводу ищем только по Telegram ID: email-адресатов
      // в списке рассылки не показываем.
      if (!familyId && who && /^\d+$/.test(who)) {
        const byTg = await db.family.findFirst({ where: { telegramId: BigInt(who) } });
        familyId = byTg?.id ?? 0;
      }
      const family = familyId ? await db.family.findUnique({ where: { id: familyId } }) : null;
      if (!family) {
        return res
          .status(400)
          .json({ error: 'Адресат не найден: выберите семью из списка или введите её Telegram ID.' });
      }
      // В список — только семьи с привязанным Telegram: остальным бот
      // написать не может, поэтому email-адресаты в рассылке бесполезны.
      if (family.telegramId === null) {
        return res
          .status(400)
          .json({ error: 'У семьи «' + family.name + '» не привязан Telegram — добавлять в список бессмысленно.' });
      }
      const existing = await db.broadcastListMember.findUnique({
        where: { listId_familyId: { listId: id, familyId: family.id } },
      });
      if (existing) return res.status(409).json({ error: 'Эта семья уже в списке' });
      await db.broadcastListMember.create({ data: { listId: id, familyId: family.id } });
      return res.json({ message: '«' + family.name + '» добавлен(а) в список' });
    }

    if (action === 'add_chat') {
      const chatId = Number(req.body?.chatId);
      const found = allowedGroupChats().find((c) => c.chatId === chatId);
      if (!found) {
        return res.status(400).json({ error: 'Чат не найден в списке разрешённых — выберите чат из списка.' });
      }
      // PRIMARY KEY (list_id, family_id): у чата family_id = 0, поэтому чат в
      // списке один (так же устроена таблица в легаси).
      const chatRow = await db.broadcastListMember.findUnique({
        where: { listId_familyId: { listId: id, familyId: 0 } },
      });
      if (chatRow) {
        return res.status(409).json({ error: 'В списке уже есть чат — сначала уберите текущий.' });
      }
      await db.broadcastListMember.create({
        data: { listId: id, familyId: 0, chatId: BigInt(chatId), chatTitle: found.title },
      });
      return res.json({ message: 'Чат «' + found.title + '» добавлен в список' });
    }

    if (action === 'remove') {
      const familyId = Number(req.body?.familyId);
      if (!familyId) return res.status(400).json({ error: 'Не указан адресат' });
      await db.broadcastListMember.delete({
        where: { listId_familyId: { listId: id, familyId } },
      });
      return res.json({ message: 'Адресат убран из списка' });
    }

    if (action === 'remove_chat') {
      await db.broadcastListMember.delete({
        where: { listId_familyId: { listId: id, familyId: 0 } },
      });
      return res.json({ message: 'Чат убран из списка' });
    }

    return res.status(400).json({ error: 'Неизвестное действие' });
  } catch (err) {
    console.error('Broadcast list update:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// GET /api/moderation/broadcast/recent — последние исходящие рассылки
// (журнал telegram_messages), чтобы админ мог удалить ошибочное сообщение.
router.get('/broadcast/recent', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.telegramMessage.findMany({
      where: { context: 'broadcast' },
      orderBy: { id: 'desc' },
      take: 30,
    });
    const familyIds = [...new Set(rows.map((r) => r.familyId).filter((v): v is number => v !== null))];
    const families = familyIds.length
      ? await db.family.findMany({ where: { id: { in: familyIds } }, select: { id: true, name: true } })
      : [];
    const nameById = new Map(families.map((f) => [f.id, f.name]));

    res.json({
      messages: rows.map((r) => ({
        id: r.id,
        chatId: r.chatId,
        messageId: r.messageId,
        recipient: r.familyId ? nameById.get(r.familyId) ?? 'семья ' + r.familyId : 'чат ' + r.chatId,
        text: r.text ?? '',
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error('Broadcast recent:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/broadcast/delete {chatId, messageId} — удалить сообщение
// из Telegram и отметку в журнале. Ошибка Bot API возвращается как есть.
router.post('/broadcast/delete', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const chatId = String(req.body?.chatId ?? '');
    const messageId = Number(req.body?.messageId);
    if (chatId === '' || !messageId) return res.status(400).json({ error: 'Не указано сообщение' });

    const token = process.env.SKAZKRAY_BOT_TOKEN || '';
    if (!token) return res.status(500).json({ error: 'Токен бота не настроен на сервере.' });

    const ok = await TelegramBot.deleteMessage(token, chatId, messageId);
    if (!ok) {
      return res.status(502).json({
        error: 'Telegram не удалил сообщение: возможно, прошло больше 48 часов или оно уже удалено.',
      });
    }
    await db.telegramMessage
      .deleteMany({ where: { chatId, messageId, context: 'broadcast' } })
      .catch(() => {});
    res.json({ message: 'Сообщение удалено' });
  } catch (err) {
    console.error('Broadcast delete:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// POST /api/moderation/broadcast/edit-text {from, to, sinceId?} — заменить
// подстроку в уже разосланных сообщениях (например исправить ссылку).
// Правит записи журнала context='broadcast', текст которых содержит `from`,
// и синхронно обновляет сами сообщения в Telegram через editMessageText.
router.post('/broadcast/edit-text', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const from = String(req.body?.from ?? '');
    const to = String(req.body?.to ?? '');
    if (from === '' || to === '') {
      return res.status(400).json({ error: 'Укажите, что заменять (from) и на что (to).' });
    }
    const token = process.env.SKAZKRAY_BOT_TOKEN || '';
    if (!token) return res.status(500).json({ error: 'Токен бота не настроен на сервере.' });

    const rows = await db.telegramMessage.findMany({
      where: { context: 'broadcast', text: { contains: from } },
      orderBy: { id: 'asc' },
    });
    if (!rows.length) return res.status(404).json({ error: 'Сообщений с таким текстом не найдено.' });

    let edited = 0;
    let failed = 0;
    const errors: Array<{ recipient: string; error: string }> = [];

    for (const row of rows) {
      if ((row.text ?? '').length === 0) continue;
      const nextText = String(row.text).split(from).join(to);
      const result = await TelegramBot.editMessageTextPlain(token, row.chatId, row.messageId, nextText);
      if (result.ok) {
        edited++;
        await db.telegramMessage
          .update({ where: { id: row.id }, data: { text: nextText.slice(0, 500) } })
          .catch(() => {});
      } else {
        failed++;
        if (errors.length < 5) {
          errors.push({ recipient: 'chat ' + row.chatId + ' / msg ' + row.messageId, error: result.error ?? 'без описания' });
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
    }

    res.json({
    total: rows.length,
    edited,
    failed,
    errors,
    message: 'Заменено: ' + edited + ' из ' + rows.length + (failed ? ', ошибок: ' + failed + '.' : '.'),
  });
  } catch (err) {
    console.error('Broadcast edit text:', err);
    res.status(500).json({ error: 'Ошибка замены' });
  }
});

// ── Подписка на алерты уровня воды (Уровень воды в Шебше) ──────────────────

/** GET /api/moderation/water-subscribers — все подписчики алертов уровня воды.
 * Администратор видит, у кого включена галочка «Получать уведомления»
 * в модалке уровня воды, и может вручную добавлять/убирать подписку. */
router.get('/water-subscribers', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const subscribers = await db.family.findMany({
      where: {
        status: 'active',
        wantsWaterAlerts: true,
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, email: true, telegramId: true },
    });

    res.json({
      subscribers: subscribers.map((f) => ({
        id: f.id,
        name: f.name,
        email: f.email,
        hasTelegram: f.telegramId !== null,
        telegramId: f.telegramId === null ? null : Number(f.telegramId),
      })),
    });
  } catch (err) {
    console.error('Water subscribers:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

/** POST /api/moderation/water-subscribers/:id/toggle — включить/выключить
 * подписку на алерты уровня воды для семьи. Тело: { enabled: boolean }. */
router.post('/water-subscribers/:id/toggle', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const enabled = req.body?.enabled === true;

    const family = await db.family.findUnique({ where: { id } });
    if (!family) return res.status(404).json({ error: 'Семья не найдена' });

    const updated = await db.family.update({
      where: { id },
      data: { wantsWaterAlerts: enabled },
      select: { id: true, name: true, wantsWaterAlerts: true },
    });

    res.json({
      message: 'Подписка «Уровень воды» для «' + updated.name + '» ' +
        (updated.wantsWaterAlerts ? 'включена' : 'выключена'),
      family: updated,
    });
  } catch (err) {
    console.error('Water subscriber toggle:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

export { router as moderationRoutes };