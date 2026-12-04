-- ТОЛЬКО ЧТЕНИЕ: поместья «Талисман», их владельцы и Telegram-аккаунты.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-talisman-telegram.sql

SELECT h.id AS household_id, h.estate_name, h.claim_surname, h.family_id AS primary_family_id,
       (SELECT COUNT(*) FROM residents r WHERE r.household_id = h.id) AS residents
FROM households h
WHERE h.estate_name LIKE '%Талисман%' OR h.claim_surname LIKE '%Талисман%'
ORDER BY h.id;

SELECT o.household_id, o.family_id, f.name, f.status,
       f.telegram_id, f.telegram_username,
       (f.id = h.family_id) AS is_primary
FROM household_owners o
JOIN households h ON h.id = o.household_id
JOIN families f ON f.id = o.family_id
WHERE h.estate_name LIKE '%Талисман%' OR h.claim_surname LIKE '%Талисман%'
ORDER BY o.household_id, is_primary DESC, o.family_id;

SELECT f.id AS family_id, f.name, f.status, f.telegram_id, f.telegram_username,
       (SELECT COUNT(*) FROM households h WHERE h.family_id = f.id) AS primary_of,
       (SELECT COUNT(*) FROM household_owners o WHERE o.family_id = f.id) AS owner_of
FROM families f
WHERE f.telegram_id IS NOT NULL
  AND (f.name LIKE '%Талисман%' OR f.telegram_username LIKE '%talisman%' OR f.telegram_username LIKE '%talism%')
ORDER BY f.id;
