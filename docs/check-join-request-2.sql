-- Только чтение: проверка заявки request_id=2 (Альховская) перед решением.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-join-request-2.sql

SET @rid = 2;

-- 1. Заявка и поместье, к которому она относится
SELECT r.id AS request_id,
       r.household_id,
       r.family_id AS requester_family_id,
       r.surname AS entered_surname,
       r.created_at,
       h.estate_name,
       h.glade,
       h.plot,
       h.family_id AS primary_family_id
FROM household_join_requests r
JOIN households h ON h.id = r.household_id
WHERE r.id = @rid;

-- 2. Все совладельцы этого поместья (аккаунты с правом одобрять заявки)
SELECT o.family_id,
       f.name AS account_name,
       f.telegram_username,
       f.status
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = (SELECT household_id FROM household_join_requests WHERE id = @rid);

-- 3. Жители поместья с фамилией Альховский (справочник «Соседи»)
SELECT res.id AS resident_id,
       res.full_name
FROM residents res
WHERE res.household_id = (SELECT household_id FROM household_join_requests WHERE id = @rid)
  AND res.full_name LIKE '%Альховск%';

-- 4. Аккаунты с фамилией Альховский во всей базе
SELECT f.id AS family_id,
       f.name AS account_name,
       f.telegram_username,
       f.status,
       h.estate_name,
       h.glade,
       h.plot
FROM families f
LEFT JOIN households h ON h.family_id = f.id
WHERE f.name LIKE '%Альховск%';
