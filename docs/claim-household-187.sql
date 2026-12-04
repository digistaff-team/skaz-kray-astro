-- ЗАПИСЬ в прод: аккаунт 127 (Андрей Пиун) становится первичным владельцем
-- участка «Участок Пиун» (household 187). Логика та же, что у
-- HouseholdProfileRepository::claim.
-- Основание: Андрей Пиун подтвердил привязку администратору.
-- Одобрение записано по его подтверждению. Поместье должно быть свободно (family_id IS NULL);
-- иначе UPDATE ниже ничего не сделает, и скрипт оставит всё как было.
-- Выполнить ОДИН раз. Уведомление в боте этот скрипт не шлёт — предупредите Андрея сами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-household-187.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 187 AND family_id = 127;
--   DELETE FROM household_owners WHERE household_id = 187 AND family_id = 127;

-- ПРОВЕРКА (только чтение): участок 187 должен быть свободен
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner, f.status
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 187;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 187 OR o.family_id = 127;

START TRANSACTION;

-- Снять прежние привязки аккаунта 127 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 127;
DELETE FROM household_owners WHERE family_id = 127;
DELETE FROM household_join_requests WHERE family_id = 127;

-- Первичная привязка — только если участок свободен
UPDATE households SET family_id = 127 WHERE id = 187 AND family_id IS NULL;

-- Прежний состав совладельцев участка — только если привязка прошла
DELETE FROM household_owners
WHERE household_id = 187
  AND EXISTS (SELECT 1 FROM households WHERE id = 187 AND family_id = 127);

INSERT INTO household_owners (household_id, family_id)
SELECT 187, 127 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 187 AND family_id = 127);

COMMIT;

-- Проверка после записи
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 187;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 187
ORDER BY o.family_id;
