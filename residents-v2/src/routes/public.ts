import { Router } from 'express';
import { db } from '../lib/db';

const router = Router();

// GET /poselenie/dnevniki (публичная лента дневников)
router.get('/diary', async (_req, res) => {
  try {
    const entries = await db.diaryEntry.findMany({
      where: { visibility: 'public', status: 'published' },
      include: {
        family: { include: { householdOwners: { include: { household: true } } } },
      },
      orderBy: { publishedAt: 'desc' },
      take: 50,
    });
    res.json(entries);
  } catch (err) {
    console.error('Public diary error:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// GET /poselenie/yarmarka (публичная ярмарка)
router.get('/products', async (_req, res) => {
  try {
    const products = await db.product.findMany({
      where: { visibility: 'public', status: 'published' },
      include: {
        family: { include: { householdOwners: { include: { household: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // images — полиморфная таблица без FK (owner_type/owner_id), в schema.prisma
    // связи с Product нет, поэтому include здесь невозможен: тянем пачкой.
    const ids = products.map((p) => p.id);
    const images = ids.length
      ? await db.image.findMany({
          where: { ownerType: 'product', ownerId: { in: ids } },
          orderBy: { sort: 'asc' },
        })
      : [];
    const byProduct = new Map<number, typeof images>();
    for (const img of images) {
      const list = byProduct.get(img.ownerId) ?? [];
      list.push(img);
      byProduct.set(img.ownerId, list);
    }

    res.json(
      products.map((p) => ({
        ...p,
        images: (byProduct.get(p.id) ?? []).slice(0, 3),
      })),
    );
  } catch (err) {
    console.error('Public products error:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// GET /poselenie/yarmarka/:id (публичная карточка товара)
router.get('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const product = await db.product.findUnique({
      where: { id },
      include: {
        family: { include: { householdOwners: { include: { household: true } } } },
      },
    });
    if (!product || product.visibility !== 'public' || product.status !== 'published') {
      return res.status(404).json({ error: 'Товар не найден' });
    }
    const images = await db.image.findMany({
      where: { ownerType: 'product', ownerId: id },
      orderBy: { sort: 'asc' },
    });
    res.json({ ...product, images });
  } catch (err) {
    console.error('Public product show error:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

// GET /poselenie/sosedi (публичный справочник — если не приватный)
router.get('/directory', async (_req, res) => {
  try {
    const sections = await db.appSection.findMany();
    const directoryEnabled = sections.find(s => s.sectionKey === 'directory')?.enabled !== false;

    if (!directoryEnabled) {
      return res.status(403).json({ error: 'Раздел скрыт' });
    }

    const owners = await db.householdOwner.findMany({
      include: { household: true },
      where: { family: { status: 'active' } },
    });
    res.json(owners);
  } catch (err) {
    console.error('Public directory error:', err);
    res.status(500).json({ error: 'Ошибка' });
  }
});

export { router as publicRoutes };
