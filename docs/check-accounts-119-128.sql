-- Только чтение: два аккаунта «Денис Станин» (119 и 128) — кто из них владелец поместья 177.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-accounts-119-128.sql

SELECT f.id AS family_id,
       f.name,
       f.email,
       f.telegram_id,
       f.telegram_username,
       f.max_user_id,
       f.status,
       f.role,
       f.created_at,
       f.approved_at,
       (SELECT COUNT(*) FROM household_join_requests r WHERE r.family_id = f.id) AS pending_requests,
       (SELECT COUNT(*) FROM households h WHERE h.family_id = f.id) AS primary_of,
       (SELECT COUNT(*) FROM household_owners o WHERE o.family_id = f.id) AS owner_of
FROM families f
WHERE f.id IN (119, 128)
ORDER BY f.id;
