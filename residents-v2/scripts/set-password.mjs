/**
 * Смена пароля жителя/администратора портала прямо в БД (Supabase Postgres).
 *
 * Зачем: страница /poselenie/vhod/ входит по паролю из families.password_hash,
 * а сброс через API (`POST /api/moderation/family/reset-password`) требует уже
 * вошедшего администратора. Если пароль забыт или аккаунт ещё pending — войти
 * нечем, и остаётся только правка БД.
 *
 * Без аргументов берёт ADMIN_USERNAME/ADMIN_PASSWORD из residents-v2/.env.
 * Запуск (из корня репозитория):
 *   node residents-v2/scripts/set-password.mjs
 *       # выставить админский пароль из .env (ADMIN_USERNAME/ADMIN_PASSWORD)
 *   node residents-v2/scripts/set-password.mjs --dry-run
 *       # только показать состояние аккаунта, ничего не менять
 *   node residents-v2/scripts/set-password.mjs --email=user@example.com --generate
 *       # сгенерировать пароль и записать его
 *   node residents-v2/scripts/set-password.mjs --email=user@example.com --password='НовыйПароль'
 *   node residents-v2/scripts/set-password.mjs --email=user@example.com --password='...' --role=admin --status=active
 *   node residents-v2/scripts/set-password.mjs --list-admins
 *
 * DATABASE_URL берётся из окружения или из residents-v2/.env.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

const HERE = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(HERE, '..', '.env') });

const ROLES = new Set(['resident', 'editor', 'admin']);
const STATUSES = new Set(['pending', 'active', 'blocked']);

function arg(name) {
  const pref = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(pref));
  return hit ? hit.slice(pref.length) : '';
}
const hasFlag = (name) => process.argv.includes(`--${name}`);

// Значения по умолчанию — из ADMIN_USERNAME/ADMIN_PASSWORD в residents-v2/.env:
// без аргументов скрипт просто выставляет админский пароль из конфига.
const email = (arg('email') || process.env.ADMIN_USERNAME || '').trim().toLowerCase();
const givenPassword = arg('password') || process.env.ADMIN_PASSWORD || null;
const role = arg('role');
const status = arg('status');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL не задан (ни в окружении, ни в residents-v2/.env).');
  process.exit(1);
}

/**
 * DATABASE_URL записан в формате Prisma: `?sslmode=require&connection_limit=1&pool_timeout=10`.
 * pg 8 трактует sslmode=require как verify-full и падает на самоподписанном
 * сертификате пулера Supabase, а connection_limit/pool_timeout ему неизвестны.
 * Поэтому режим SSL задаём явно, лишние параметры вырезаем.
 */
function dbConfig(raw) {
  const url = new URL(raw);
  const sslmode = url.searchParams.get('sslmode');
  const looseSsl = sslmode === 'require' || sslmode === 'prefer' || sslmode === 'verify-ca';
  for (const p of ['sslmode', 'connection_limit', 'pool_timeout', 'pgbouncer']) {
    url.searchParams.delete(p);
  }
  const cfg = { connectionString: url.toString() };
  if (looseSsl) cfg.ssl = { rejectUnauthorized: false };
  return cfg;
}

const client = new pg.Client(dbConfig(process.env.DATABASE_URL));

/** Пароль без похожих символов (l/1/I, O/0) — его диктуют по телефону. */
function generatePassword(len = 12) {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

async function main() {
  await client.connect();

  if (hasFlag('list-admins')) {
    const { rows } = await client.query(
      "SELECT id, name, role, status FROM families WHERE role IN ('editor','admin') ORDER BY role DESC, id"
    );
    if (!rows.length) console.log('Аккаунтов editor/admin нет.');
    else console.table(rows);
    return;
  }

  if (!email) {
    console.error('Укажите --email=... (или --list-admins).');
    process.exitCode = 1;
    return;
  }

  const { rows } = await client.query(
    'SELECT id, email, name, role, status, password_hash FROM families WHERE lower(email) = $1',
    [email]
  );

  if (!rows.length) {
    console.error(`Аккаунт ${email} не найден. Посмотрите --list-admins или зарегистрируйте через /poselenie/vhod/.`);
    process.exitCode = 1;
    return;
  }

  const fam = rows[0];
  console.log('Найден аккаунт:');
  console.table([{ id: fam.id, name: fam.name, role: fam.role, status: fam.status }]);

  // --dry-run = только посмотреть аккаунт: пароль из ADMIN_PASSWORD не применяем.
  const dryRun = hasFlag('dry-run');
  const needsPassword = !dryRun && (givenPassword !== null || hasFlag('generate'));
  const needsRole = role !== '';
  const needsStatus = status !== '';

  if (!needsPassword && !needsRole && !needsStatus) {
    console.log('Изменений нет (только просмотр). Добавьте --generate, --password=..., --role=..., --status=...');
    return;
  }

  if (needsRole && !ROLES.has(role)) {
    console.error(`Недопустимая роль «${role}». Возможные: ${[...ROLES].join(', ')}.`);
    process.exitCode = 1;
    return;
  }
  if (needsStatus && !STATUSES.has(status)) {
    console.error(`Недопустимый статус «${status}». Возможные: ${[...STATUSES].join(', ')}.`);
    process.exitCode = 1;
    return;
  }

  const sets = [];
  const params = [];

  let password = '';
  if (needsPassword) {
    password = hasFlag('generate') ? generatePassword() : givenPassword;
    if (password.length < 8) {
      console.error('Пароль должен быть не короче 8 символов.');
      process.exitCode = 1;
      return;
    }
    // Те же 10 раундов, что hashPassword() в src/lib/crypto.ts — иначе
    // verifyPassword на входе останется совместим (bcrypt сам читает cost из хеша).
    params.push(bcrypt.hashSync(password, 10));
    sets.push(`password_hash = $${params.length}`);
  }
  if (needsRole) {
    params.push(role);
    sets.push(`role = $${params.length}`);
  }
  if (needsStatus) {
    params.push(status);
    sets.push(`status = $${params.length}`);
  }
  params.push(fam.id);

  await client.query(`UPDATE families SET ${sets.join(', ')} WHERE id = $${params.length}`, params);

  console.log('Готово. Теперь:');
  if (needsPassword) console.log(`  email:    ${fam.email}\n  пароль:   ${password}`);
  if (needsRole) console.log(`  роль:     ${role}`);
  if (needsStatus) console.log(`  статус:   ${status}`);
  console.log('  вход:     https://skaz-kray.ru/poselenie/vhod/');
}

main()
  .catch((err) => {
    console.error('Ошибка:', err.message);
    process.exitCode = 1;
  })
  .finally(() => client.end().catch(() => {}));