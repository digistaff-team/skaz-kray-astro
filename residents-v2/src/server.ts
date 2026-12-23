// dotenv/config обязан быть ПЕРВЫМ импортом: lib/auth.ts читает process.env.JWT_SECRET
// на уровне модуля, а в собранном CommonJS все require идут строго в этом порядке.
// Просто вызвать dotenv.config() между импортами нельзя — сборка поднимет её наверх.
import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { redactSecrets } from './middleware/redact';

import { authRoutes } from './routes/auth';
import { cabinetRoutes } from './routes/cabinet';
import { diaryRoutes } from './routes/diary';
import { productRoutes } from './routes/product';
import { profileRoutes } from './routes/profile';
import { moderationRoutes } from './routes/moderation';
import { toolRoutes } from './routes/tool';
import { bookRoutes } from './routes/book';
import { tripRoutes } from './routes/trip';
import { deliveryRoutes } from './routes/delivery';
import { purchaseRoutes } from './routes/purchase';
import { tgRoutes } from './routes/tg';
import { tgMediaRoutes } from './routes/tg-media';
import { maxRoutes } from './routes/max';
import { councilRoutes } from './routes/council';
import { publicRoutes } from './routes/public';
import { healthRoutes } from './routes/health';
import { residentsRoutes } from './routes/residents';
import { houseRoutes } from './routes/house';
import { budgetRoutes } from './routes/budget';
import { tasksRoutes } from './routes/tasks';
import { waterLevelRoutes } from './routes/water-level';
import { waterAlertRoutes } from './routes/waterAlert';
import { newsletterRoutes } from './routes/newsletter';

const app = express();

// Безопасность
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https://"],
    },
  },
}));
// CORS: статика skaz-kray.ru ходит в API напрямую (мимо прокси с 308 apex → www,
// который терял Authorization). Разрешаем apex, www, BASE_URL и локальный dev.
const CORS_ORIGINS = [
  process.env.BASE_URL,
  'https://skaz-kray.ru',
  'https://www.skaz-kray.ru',
  'http://localhost:4321',
  'http://127.0.0.1:4321',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
].filter((v): v is string => Boolean(v));
app.use(cors({
  credentials: true,
  origin: (origin, cb) => {
    if (!origin || CORS_ORIGINS.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
}));
app.use(express.json({ limit: '200mb' }));
app.use(express.urlencoded({ extended: true, limit: '200mb' }));
app.use(cookieParser());

// Контроллеры отдают records целиком, поэтому password_hash вырезается здесь —
// иначе он уходит в JSON вместе с объектами family/councilMember.
app.use(redactSecrets);

// Статика (только при локальном запуске — на Vercel её нет)
if (process.env.NODE_ENV !== 'production') {
  app.use('/poselenie/uploads', express.static('./uploads'));
}

// Роуты
app.use('/api/auth', authRoutes);
app.use('/api/cabinet', cabinetRoutes);
app.use('/api/diary', diaryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/moderation', moderationRoutes);
app.use('/api/tools', toolRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/trips', tripRoutes);
app.use('/api/deliveries', deliveryRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/tg', tgRoutes);
app.use('/api/tg-media', tgMediaRoutes);
app.use('/api/max', maxRoutes);
app.use('/api/council', councilRoutes);
app.use('/api/residents', residentsRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/house', houseRoutes);
app.use('/api/budget', budgetRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/water', waterLevelRoutes);
app.use('/api/water', waterAlertRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/email', newsletterRoutes);

// Health check
app.get('/api/health', (_req: any, res: any) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404
app.use((_req: any, res: any) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler: body-parser/http-errors кладут statusCode (400 у битого JSON),
// пробрасываем его; 5xx остаются общими, чтобы не светить детали внутренностей.
app.use((err: Error & { statusCode?: number; status?: number; expose?: boolean }, _req: any, res: any, _next: any) => {
  const status = err.statusCode ?? err.status ?? 500;
  if (status >= 500) {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
  // 4xx: отдаём сообщение только если оно помечено безопасным (expose) или своё
  const message =
    err.expose === true && typeof err.message === 'string'
      ? err.message
      : status === 400
        ? 'Bad request'
        : 'Request error';
  res.status(status).json({ error: message });
});

// Локальный запуск (для dev-тестов на abconsult)
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`Residents V2 running on port ${PORT}`);
  });
}

// Vercel сам принимает (req, res) в нативном рантайме — serverless-http здесь
// не нужен: он ждёт событие AWS Lambda и зависает до таймаута (504/Task timed out).
// Express-приложение само является функцией (req, res) и валидно как default export.
export default app;
