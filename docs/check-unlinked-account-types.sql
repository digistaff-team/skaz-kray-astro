-- ТОЛЬКО ЧТЕНИЕ: активные аккаунты без поместья и участка с типом входа.
-- Тип: MAX (есть max_user_id), Telegram (есть telegram_id/username или email @telegram.local), иначе email.
-- Пароли не выбираются. Сами email не выводятся, только признак наличия.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-unlinked-account-types.sql

SELECT f.id AS family_id,
       f.name,
       CASE
           WHEN f.max_user_id IS NOT NULL THEN 'MAX'
           WHEN f.telegram_id IS NOT NULL OR f.telegram_username IS NOT NULL OR f.email LIKE '%@telegram.local' THEN 'Telegram'
           WHEN f.email IS NOT NULL AND f.email <> '' THEN 'email'
           ELSE 'нет входа'
       END AS account_type,
       (f.email IS NOT NULL AND f.email <> '') AS has_email
FROM families f
WHERE f.status = 'active'
  AND NOT EXISTS (SELECT 1 FROM households h WHERE h.family_id = f.id)
  AND NOT EXISTS (SELECT 1 FROM household_owners o WHERE o.family_id = f.id)
ORDER BY account_type, f.id;
