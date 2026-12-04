-- Только чтение: ожидающие заявки и их поместья (заявки 4–8 и все остальные, если есть).
-- Для каждой: есть ли владелец у поместья, сколько совладельцев, совпадает ли фамилия с жителями,
-- и какие аккаунты с этой фамилией существуют.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-join-requests-4-8.sql

-- 1. Ожидающие заявки и состояние их поместий
SELECT r.id AS request_id,
       r.family_id,
       f.name AS account_name,
       f.telegram_username,
       r.surname AS entered_surname,
       r.created_at AS requested_at,
       h.id AS household_id,
       h.estate_name,
       h.glade,
       h.plot,
       h.family_id AS primary_family_id,
       (SELECT COUNT(*) FROM household_owners o WHERE o.household_id = h.id) AS owners_count,
       (SELECT COUNT(*) FROM residents res
        WHERE res.household_id = h.id AND res.full_name LIKE CONCAT('%', r.surname, '%')) AS matching_residents
FROM household_join_requests r
JOIN families f ON f.id = r.family_id
JOIN households h ON h.id = r.household_id
ORDER BY r.id;

-- 2. Жители поместья с фамилией из заявки
SELECT r.id AS request_id,
       res.full_name AS resident_name
FROM household_join_requests r
JOIN residents res
  ON res.household_id = r.household_id
 AND res.full_name LIKE CONCAT('%', r.surname, '%')
ORDER BY r.id, res.full_name;

-- 3. Аккаунты с фамилией из заявки и их поместья
SELECT r.id AS request_id,
       f.id AS family_id,
       f.name AS account_name,
       f.telegram_username,
       f.status,
       h.estate_name,
       h.glade,
       h.plot
FROM household_join_requests r
JOIN families f ON f.name LIKE CONCAT('%', r.surname, '%')
LEFT JOIN households h ON h.family_id = f.id
ORDER BY r.id, f.id;
