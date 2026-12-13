import { Router } from 'express';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { panel, WaterPanel } from '../services/waterLevel';
import { checkWaterAlert } from '../services/waterAlert';

const router = Router();

/**
 * Панель «Уровень воды в Шебше» — порт WaterLevelController.
 * Отдаёт JSON: уровень, статус, диаграмма.
 * Заодно проверяет алерты: дневного крона мало, а открытие панели — частый
 * повод переоценить обстановку (проверка идемпотентна, лишних сообщений нет).
 */

router.get('/', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const data: WaterPanel = await panel(new Date());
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

export { router as waterLevelRoutes };
