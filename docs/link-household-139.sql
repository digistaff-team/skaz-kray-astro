-- ЗАПИСЬ в прод: назначить первичного владельца поместью «Мечта» (household 139)
-- аккаунтом Сергея Альховского (family 139, Sergey21555). Выполнить ОДИН раз.
-- Без владельца заявку жены (request 2, аккаунт 123) одобрить нельзя: одобряет только совладелец.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/link-household-139.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 139 AND family_id = 139;
--   DELETE FROM household_owners WHERE household_id = 139 AND family_id = 139;

START TRANSACTION;

UPDATE households
SET family_id = 139
WHERE id = 139 AND family_id IS NULL;

INSERT INTO household_owners (household_id, family_id, created_at)
SELECT 139, 139, NOW() FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 139 AND family_id = 139)
  AND NOT EXISTS (SELECT 1 FROM household_owners WHERE family_id = 139);

COMMIT;

-- Проверка после записи
SELECT h.id AS household_id, h.estate_name, h.family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 139;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 139;
