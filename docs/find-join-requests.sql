-- Только чтение: заявки на присоединение к занятому поместью и личные сообщения семье.
-- Истории заявок в БД нет: одобрение, отклонение и отзыв УДАЛЯЮТ строку из
-- household_join_requests. Поэтому смотрим три источника:
--   1) ожидающие заявки аккаунта (household_join_requests);
--   2) ожидающие заявки с нужной фамилией (@surname, если задана);
--   3) личные сообщения бота семье (telegram_messages) — отклонение и одобрение
--      шлют уведомление, в тексте видно, что произошло.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/find-join-requests.sql

SET @q = 'Pixxel';
SET @like = CONCAT('%', @q, '%');

-- Фамилия, которую ввёл заявитель (поле surname). Пусто = не фильтровать.
SET @surname = '';
SET @surname_like = CONCAT('%', @surname, '%');

-- 1. Ожидающие заявки аккаунтов, найденных по @q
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
       owner.name AS primary_owner_account
FROM household_join_requests r
JOIN families f ON f.id = r.family_id
JOIN households h ON h.id = r.household_id
LEFT JOIN families owner ON owner.id = h.family_id
WHERE f.name LIKE @like
   OR f.telegram_username LIKE @like
   OR f.email LIKE @like
ORDER BY r.created_at;

-- 2. Все ожидающие заявки с фамилией из @surname (если задана)
SELECT r.id AS request_id,
       r.family_id,
       f.name AS account_name,
       f.telegram_username,
       r.surname AS entered_surname,
       r.created_at AS requested_at,
       h.estate_name,
       h.glade,
       h.plot
FROM household_join_requests r
JOIN families f ON f.id = r.family_id
JOIN households h ON h.id = r.household_id
WHERE @surname = '' OR r.surname LIKE @surname_like
ORDER BY r.created_at;

-- 3. Личные сообщения бота найденным аккаунтам (отклонение/одобрение заявки видно по тексту)
SELECT t.created_at,
       f.id AS family_id,
       f.name AS account_name,
       t.context,
       t.kind,
       t.text
FROM telegram_messages t
JOIN families f ON f.id = t.family_id
WHERE (f.name LIKE @like OR f.telegram_username LIKE @like OR f.email LIKE @like)
ORDER BY t.created_at;
