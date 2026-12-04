-- ТОЛЬКО ЧТЕНИЕ: поместья Рыбиных, Радосвета, Грушко (название, фамилия заявки, владельцы, жители).
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-households-rybin-radosvet-grushko.sql

SELECT h.id AS household_id, h.estate_name, h.claim_surname, h.family_id AS primary_family_id,
       (SELECT COUNT(*) FROM household_owners o WHERE o.household_id = h.id) AS owners,
       (SELECT COUNT(*) FROM residents r WHERE r.household_id = h.id) AS residents
FROM households h
WHERE h.estate_name LIKE '%Рыбин%' OR h.estate_name LIKE '%Радосвет%' OR h.estate_name LIKE '%Грушк%'
   OR h.claim_surname LIKE '%Рыбин%' OR h.claim_surname LIKE '%Радосвет%' OR h.claim_surname LIKE '%Грушк%'
ORDER BY h.id;

SELECT r.id, r.household_id, r.full_name
FROM residents r
WHERE r.household_id IN (
    SELECT h.id FROM households h
    WHERE h.estate_name LIKE '%Рыбин%' OR h.estate_name LIKE '%Радосвет%' OR h.estate_name LIKE '%Грушк%'
       OR h.claim_surname LIKE '%Рыбин%' OR h.claim_surname LIKE '%Радосвет%' OR h.claim_surname LIKE '%Грушк%'
)
ORDER BY r.household_id, r.id;

SELECT f.id AS family_id, f.name, f.status
FROM families f
WHERE f.id IN (99, 100, 104, 37, 36, 108)
ORDER BY f.id;
