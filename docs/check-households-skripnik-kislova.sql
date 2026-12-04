-- ТОЛЬКО ЧТЕНИЕ: поместья и участки со словами «Скрипник» и «Кислов» в названии или фамилии заявки.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-households-skripnik-kislova.sql

SELECT h.id AS household_id, h.estate_name, h.claim_surname, h.family_id AS primary_family_id,
       f.name AS primary_owner,
       (SELECT COUNT(*) FROM household_owners o WHERE o.household_id = h.id) AS owners,
       (SELECT COUNT(*) FROM residents r WHERE r.household_id = h.id) AS residents
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.estate_name LIKE '%Скрипник%' OR h.estate_name LIKE '%Кислов%'
   OR h.claim_surname LIKE '%Скрипник%' OR h.claim_surname LIKE '%Кислов%'
ORDER BY h.id;

SELECT r.id, r.household_id, r.full_name
FROM residents r
JOIN households h ON h.id = r.household_id
WHERE (h.estate_name LIKE '%Скрипник%' OR h.estate_name LIKE '%Кислов%'
    OR h.claim_surname LIKE '%Скрипник%' OR h.claim_surname LIKE '%Кислов%')
ORDER BY r.household_id, r.id;
