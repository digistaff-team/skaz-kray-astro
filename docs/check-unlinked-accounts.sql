-- ТОЛЬКО ЧТЕНИЕ: активные аккаунты, не привязанные ни к поместью, ни к участку.
-- «Привязан» = аккаунт является первичным владельцем households.family_id
-- или указан в household_owners.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-unlinked-accounts.sql

SELECT f.id AS family_id, f.name, f.status, f.telegram_username,
       (SELECT COUNT(*) FROM household_join_requests r WHERE r.family_id = f.id) AS join_requests
FROM families f
WHERE f.status = 'active'
  AND NOT EXISTS (SELECT 1 FROM households h WHERE h.family_id = f.id)
  AND NOT EXISTS (SELECT 1 FROM household_owners o WHERE o.family_id = f.id)
ORDER BY f.id;
