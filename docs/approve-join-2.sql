-- ЗАПИСЬ в прод: одобрить заявку 2 — аккаунт 123 (Жанна Альховская) становится
-- совладельцем поместья «Мечта» (household 139). Логика та же, что у
-- ProfileController::approveJoin (mode=owner) → HouseholdProfileRepository::joinAsOwner.
-- Основание: Сергей Альховский (владелец, аккаунт 139) прямо подтвердил решение
-- администратору; сам войти в портал не может. Одобрение записано по его подтверждению.
-- Выполнить ОДИН раз. Уведомление Жанне в боте этот скрипт не шлёт — предупредите её сами.
-- Аккаунт 132 (второй «Жанна Альховская», ZhannaA888) этим скриптом не затрагивается.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-join-2.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 139 AND family_id = 123;
--   INSERT INTO household_join_requests (id, household_id, family_id, surname, created_at)
--     VALUES (2, 139, 123, 'Альховская', '2026-09-30 10:52:14');

START TRANSACTION;

-- Заявка должна ещё существовать и вести именно в это поместье
DELETE FROM household_join_requests
WHERE id = 2 AND household_id = 139 AND family_id = 123;

-- Снять прежние привязки аккаунта 123 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 123;
DELETE FROM household_owners WHERE family_id = 123;

-- Добавить совладельца; только если первичный владелец 139 на месте
INSERT INTO household_owners (household_id, family_id)
SELECT 139, 123 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 139 AND family_id = 139);

COMMIT;

-- Проверка после записи
SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 139;

SELECT COUNT(*) AS pending_requests_left
FROM household_join_requests
WHERE id = 2;
