-- ЗАПИСЬ в прод: одобрить заявку 7 — аккаунт 113 (Ирина Денисова) становится
-- совладельцем поместья «Поместье Денисовых» (household 141). Логика та же, что у
-- ProfileController::approveJoin (mode=owner) → HouseholdProfileRepository::joinAsOwner.
-- Основание: Сергей Денисов (первичный владелец, аккаунт 136, Dss20) прямо подтвердил решение
-- администратору; сам войти в Telegram не может. Одобрение записано по его подтверждению.
-- Выполнить ОДИН раз. Уведомление Ирине в боте этот скрипт не шлёт — предупредите её сами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-join-7.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 141 AND family_id = 113;
--   INSERT INTO household_join_requests (id, household_id, family_id, surname, created_at)
--     VALUES (7, 141, 113, 'Денисова', '2026-10-17 21:58:14');

START TRANSACTION;

-- Заявка должна ещё существовать и вести именно в это поместье
DELETE FROM household_join_requests
WHERE id = 7 AND household_id = 141 AND family_id = 113;

-- Снять прежние привязки аккаунта 113 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 113;
DELETE FROM household_owners WHERE family_id = 113;

-- Добавить совладельца; только если первичный владелец 136 на месте
INSERT INTO household_owners (household_id, family_id)
SELECT 141, 113 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 141 AND family_id = 136);

COMMIT;

-- Проверка после записи
SELECT o.household_id, o.family_id, f.name, f.telegram_username
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 141
ORDER BY o.family_id;

SELECT COUNT(*) AS pending_requests_left
FROM household_join_requests;
