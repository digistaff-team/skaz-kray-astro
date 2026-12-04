-- ТОЛЬКО ЧТЕНИЕ: Telegram-аккаунт master_zan и поместье Злыдни.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-master-zan-zlydni.sql

SELECT f.id AS family_id, f.name, f.status, f.telegram_id, f.telegram_username,
       (SELECT COUNT(*) FROM households h WHERE h.family_id = f.id) AS primary_of,
       (SELECT COUNT(*) FROM household_owners o WHERE o.family_id = f.id) AS owner_of
FROM families f
WHERE f.telegram_username LIKE '%master_zan%' OR f.name LIKE '%master%' OR f.name LIKE '%Zan%';

SELECT h.id AS household_id, h.estate_name, h.claim_surname, h.family_id AS primary_family_id,
       (SELECT COUNT(*) FROM household_owners o WHERE o.household_id = h.id) AS owners,
       (SELECT COUNT(*) FROM residents r WHERE r.household_id = h.id) AS residents
FROM households h
WHERE h.estate_name LIKE '%Злыдн%' OR h.claim_surname LIKE '%Злыдн%'
ORDER BY h.id;

SELECT r.id AS resident_id, r.household_id, r.full_name
FROM residents r
JOIN households h ON h.id = r.household_id
WHERE h.estate_name LIKE '%Злыдн%' OR h.claim_surname LIKE '%Злыдн%'
ORDER BY r.household_id, r.id;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN households h ON h.id = o.household_id
JOIN families f ON f.id = o.family_id
WHERE h.estate_name LIKE '%Злыдн%' OR h.claim_surname LIKE '%Злыдн%'
ORDER BY o.household_id, o.family_id;
