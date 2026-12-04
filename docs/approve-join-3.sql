-- ЗАПИСЬ в прод: одобрить заявку 3 — аккаунт 128 (Денис Станин, Telegram) становится
-- совладельцем поместья «Поющие сердца» (household 177). Логика та же, что у
-- ProfileController::approveJoin (mode=owner) → HouseholdProfileRepository::joinAsOwner.
-- Выполнить ОДИН раз, после привязки владельца 119 (docs/link-household-177.sql).
-- Личного уведомления заявителю в боте этот скрипт не шлёт — при желании предупредите Дениса.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-join-3.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 177 AND family_id = 128;
--   INSERT INTO household_join_requests (id, household_id, family_id, surname, created_at)
--     VALUES (3, 177, 128, 'Станин', '2026-10-04 07:01:15');

START TRANSACTION;

-- Заявка должна ещё существовать и вести именно в это поместье
DELETE FROM household_join_requests
WHERE id = 3 AND household_id = 177 AND family_id = 128;

-- Снять прежние привязки аккаунта 128 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 128;
DELETE FROM household_owners WHERE family_id = 128;

-- Добавить совладельца
INSERT INTO household_owners (household_id, family_id)
SELECT 177, 128 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 177 AND family_id = 119);

COMMIT;

-- Проверка после записи
SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 177;

SELECT COUNT(*) AS pending_requests_left
FROM household_join_requests
WHERE id = 3;
