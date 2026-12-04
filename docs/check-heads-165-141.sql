-- ТОЛЬКО ЧТЕНИЕ: состояние поместий 165 (Шишковских) и 141 (Денисовых).
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-heads-165-141.sql

SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner, f.status, h.claim_surname
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id IN (165, 141)
ORDER BY h.id;

SELECT o.household_id, o.family_id, f.name, f.status
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id IN (165, 141)
ORDER BY o.household_id, o.family_id;

SELECT r.id, r.household_id, r.family_id, r.surname, r.created_at
FROM household_join_requests r
WHERE r.household_id IN (165, 141)
ORDER BY r.household_id, r.id;

SELECT f.id AS family_id, f.name, f.status, f.telegram_username,
       (SELECT GROUP_CONCAT(h.id) FROM households h WHERE h.family_id = f.id) AS primary_of_households,
       (SELECT GROUP_CONCAT(o.household_id) FROM household_owners o WHERE o.family_id = f.id) AS owner_of_households
FROM families f
WHERE f.id IN (134, 136, 113)
ORDER BY f.id;
