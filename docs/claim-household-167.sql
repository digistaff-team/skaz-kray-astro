-- ЗАПИСЬ в прод: аккаунт 118 (OLGA Vaganova, Ольга Ваганова) становится первичным владельцем
-- поместья «Поместье Вагановых» (household 167). Логика та же, что у
-- HouseholdProfileRepository::claim.
-- Основание: Ольга Ваганова подтвердила привязку администратору.
-- Одобрение записано по её подтверждению. Поместье должно быть свободно (family_id IS NULL);
-- иначе UPDATE ниже ничего не сделает, и скрипт оставит всё как было.
-- Выполнить ОДИН раз. Уведомление в боте этот скрипт не шлёт — предупредите Ольгу сами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-household-167.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 167 AND family_id = 118;
--   DELETE FROM household_owners WHERE household_id = 167 AND family_id = 118;

-- ПРОВЕРКА (только чтение): поместье 167 должно быть свободно
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner, f.status
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 167;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 167 OR o.family_id = 118;

START TRANSACTION;

-- Снять прежние привязки аккаунта 118 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 118;
DELETE FROM household_owners WHERE family_id = 118;
DELETE FROM household_join_requests WHERE family_id = 118;

-- Первичная привязка — только если поместье свободно
UPDATE households SET family_id = 118 WHERE id = 167 AND family_id IS NULL;

-- Прежний состав совладельцев поместья — только если привязка прошла
DELETE FROM household_owners
WHERE household_id = 167
  AND EXISTS (SELECT 1 FROM households WHERE id = 167 AND family_id = 118);

INSERT INTO household_owners (household_id, family_id)
SELECT 167, 118 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 167 AND family_id = 118);

COMMIT;

-- Проверка после записи
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 167;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 167
ORDER BY o.family_id;
