-- ТОЛЬКО ЧТЕНИЕ: поместья с «Науменк» в названии или фамилии заявки, жители, аккаунт 122.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-households-naumenko.sql

SELECT h.id AS household_id, h.estate_name, h.claim_surname, h.family_id AS primary_family_id,
       (SELECT COUNT(*) FROM household_owners o WHERE o.household_id = h.id) AS owners,
       (SELECT COUNT(*) FROM residents r WHERE r.household_id = h.id) AS residents
FROM households h
WHERE h.estate_name LIKE '%Науменк%' OR h.claim_surname LIKE '%Науменк%'
ORDER BY h.id;

SELECT r.id, r.household_id, r.full_name
FROM residents r
JOIN households h ON h.id = r.household_id
WHERE h.estate_name LIKE '%Науменк%' OR h.claim_surname LIKE '%Науменк%'
ORDER BY r.household_id, r.id;

SELECT f.id AS family_id, f.name, f.status,
       (SELECT COUNT(*) FROM households h WHERE h.family_id = f.id) AS primary_of,
       (SELECT COUNT(*) FROM household_owners o WHERE o.family_id = f.id) AS owner_of
FROM families f
WHERE f.id = 122;
