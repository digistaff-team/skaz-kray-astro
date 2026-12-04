-- Только чтение: кто владелец поместья заявки 4 (household 136) и есть ли аккаунт Максима Жулидова.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-request-4-owner.sql

-- 1. Поместье заявки 4 и его первичный владелец
SELECT h.id AS household_id,
       h.estate_name,
       h.family_id AS primary_family_id,
       f.name AS primary_owner,
       f.telegram_username,
       f.telegram_id,
       f.max_user_id
FROM household_join_requests r
JOIN households h ON h.id = r.household_id
LEFT JOIN families f ON f.id = h.family_id
WHERE r.id = 4;

-- 2. Все совладельцы поместья
SELECT o.family_id, f.name, f.telegram_username, f.status
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = (SELECT household_id FROM household_join_requests WHERE id = 4);

-- 3. Жители поместья с фамилией Жулидов
SELECT res.id AS resident_id, res.full_name
FROM residents res
WHERE res.household_id = (SELECT household_id FROM household_join_requests WHERE id = 4)
  AND res.full_name LIKE '%Жулидов%';

-- 4. Аккаунты с фамилией Жулидов во всей базе
SELECT f.id AS family_id, f.name, f.telegram_username, f.max_user_id, f.status,
       h.estate_name, h.glade, h.plot
FROM families f
LEFT JOIN households h ON h.family_id = f.id
WHERE f.name LIKE '%Жулидов%' OR f.name LIKE '%Максим%';
