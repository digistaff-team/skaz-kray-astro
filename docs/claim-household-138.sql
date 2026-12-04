-- ЗАПИСЬ в прод: аккаунт 131 (Георгий Шахназаров) становится первичным владельцем
-- «Поместья Шахназаровых (Процветания)» (household 138). Логика та же, что у
-- HouseholdProfileRepository::claim.
-- Основание: Георгий Шахназаров подтвердил привязку администратору.
-- Одобрение записано по его подтверждению.
-- Все записи выполняются только если поместье 138 сейчас свободно (@free = 1).
-- Если 138 уже привязано (например, по link-heads-5-6-8.sql), скрипт ничего не меняет.
-- Выполнить ОДИН раз. Уведомление в боте этот скрипт не шлёт — предупредите Георгия сами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-household-138.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 138 AND family_id = 131;
--   DELETE FROM household_owners WHERE household_id = 138 AND family_id = 131;

-- ПРОВЕРКА (только чтение): поместье 138 должно быть свободно (@free = 1)
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner, f.status
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 138;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 138 OR o.family_id = 131;

SET @free := (SELECT COUNT(*) FROM households WHERE id = 138 AND family_id IS NULL);
SELECT @free AS household_138_is_free;

START TRANSACTION;

-- Снять прежние привязки аккаунта 131 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 131 AND @free = 1;
DELETE FROM household_owners WHERE family_id = 131 AND @free = 1;
DELETE FROM household_join_requests WHERE family_id = 131 AND @free = 1;

-- Прежний состав совладельцев поместья — только если оно было свободно
DELETE FROM household_owners WHERE household_id = 138 AND @free = 1;

-- Первичная привязка
UPDATE households SET family_id = 131 WHERE id = 138 AND family_id IS NULL AND @free = 1;

INSERT INTO household_owners (household_id, family_id)
SELECT 138, 131 FROM DUAL
WHERE @free = 1
  AND EXISTS (SELECT 1 FROM households WHERE id = 138 AND family_id = 131);

COMMIT;

-- Проверка после записи
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 138;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 138
ORDER BY o.family_id;
