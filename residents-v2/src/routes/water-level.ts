import { Router } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { panel, WaterPanel } from '../services/waterLevel';
import { checkWaterAlert } from '../services/waterAlert';
import { db } from '../lib/db';

const router = Router();

/**
 * Панель «Уровень воды в Шебше» — порт WaterLevelController.
 * Отдаёт JSON: уровень, статус, диаграмма и подписку текущего жителя
 * на личные алерты воды (чек-бокс «Получать уведомления» в модалке).
 * Заодно проверяет алерты: дневного крона мало, а открытие панели — частый
 * повод переоценить обстановку (проверка идемпотентна, лишних сообщений нет).
 */

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data: WaterPanel = await panel(new Date());
    // Флаг подписки текущего жителя — по умолчанию false (opt-in).
    // Чек-бокс показываем только тем, у кого есть Telegram-ID: личное сообщение
    // уходит в Telegram, семье без telegramId дойти не может.
    if (req.user) {
      const fam = await db.family.findUnique({
        where: { id: req.user.familyId },
        select: { wantsWaterAlerts: true, telegramId: true },
      });
      data.wantsWaterAlerts = fam?.wantsWaterAlerts ?? false;
      data.canSubscribe = fam?.telegramId != null;
    }
    // Сбой алерта не должен ломать панель.
    checkWaterAlert(new Date()).catch((err) => {
      console.error('Water alert error:', err);
    });
    res.json(data);
  } catch (err) {
    console.error('Water level error:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

/**
 * Переключить личную подписку текущего жителя на алерты воды
 * (чек-бокс «Получать уведомления» в модалке уровня воды).
 * Тело: { enabled: boolean }.
 */
router.post('/alerts-toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Не авторизован' });
    }
    const enabled = req.body?.enabled === true;
    await db.family.update({
      where: { id: req.user.familyId },
      data: { wantsWaterAlerts: enabled },
    });
    return res.json({ enabled });
  } catch (err) {
    console.error('Water alerts toggle error:', err);
    return res.status(500).json({ error: 'Ошибка' });
  }
});

export { router as waterLevelRoutes };
