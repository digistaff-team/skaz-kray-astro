-- ЗАПИСЬ в прод: аккаунт 102 (Maxim Rytikov, Максим Рытиков) становится совладельцем
-- поместья «Радужный лес» (household 162, «Рытиковых»). Логика та же, что у
-- ProfileController::approveJoin (mode=owner) → HouseholdProfileRepository::joinAsOwner.
-- Основание: Татьяна Рытикова (первичный владелец, аккаунт 96) подтвердила привязку
-- администратору. Одобрение записано по её подтверждению.
-- Выполнить ОДИН раз. Уведомление Максиму в боте этот скрипт не шлёт — предупредите его сами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-join-102.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 162 AND family_id = 102;

-- ПРОВЕРКА (только чтение): первичный владелец 162 должен быть 96; аккаунт 102 — без привязок
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner, f.status
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 162;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 162 OR o.family_id = 102;

START TRANSACTION;

-- Снять прежние привязки аккаунта 102 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 102;
DELETE FROM household_owners WHERE family_id = 102;
DELETE FROM household_join_requests WHERE family_id = 102;

-- Добавить совладельца; только если первичный владелец 96 на месте
INSERT INTO household_owners (household_id, family_id)
SELECT 162, 102 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 162 AND family_id = 96);

COMMIT;

-- Проверка после записи
SELECT o.household_id, o.family_id, f.name, f.telegram_username
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 162
ORDER BY o.family_id;
