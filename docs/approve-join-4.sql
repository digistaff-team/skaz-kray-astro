-- ЗАПИСЬ в прод: одобрить заявку 4 — аккаунт 130 (Ольга Жулидова) становится
-- совладельцем поместья «Поместье Жулидовых» (household 136). Логика та же, что у
-- ProfileController::approveJoin (mode=owner) → HouseholdProfileRepository::joinAsOwner.
-- Основание: Максим Жулидов (первичный владелец, аккаунт 89) прямо подтвердил решение
-- администратору; сам войти в портал не может. Одобрение записано по его подтверждению.
-- Выполнить ОДИН раз. Уведомление Ольге в боте этот скрипт не шлёт — предупредите её сами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-join-4.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 136 AND family_id = 130;
--   INSERT INTO household_join_requests (id, household_id, family_id, surname, created_at)
--     VALUES (4, 136, 130, 'Жулидова', '2026-10-17 18:40:02');

START TRANSACTION;

-- Заявка должна ещё существовать и вести именно в это поместье
DELETE FROM household_join_requests
WHERE id = 4 AND household_id = 136 AND family_id = 130;

-- Снять прежние привязки аккаунта 130 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 130;
DELETE FROM household_owners WHERE family_id = 130;

-- Добавить совладельца; только если первичный владелец 89 на месте
INSERT INTO household_owners (household_id, family_id)
SELECT 136, 130 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 136 AND family_id = 89);

COMMIT;

-- Проверка после записи
SELECT o.household_id, o.family_id, f.name, f.telegram_username
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 136
ORDER BY o.family_id;

SELECT COUNT(*) AS pending_requests_left
FROM household_join_requests
WHERE id = 4;
