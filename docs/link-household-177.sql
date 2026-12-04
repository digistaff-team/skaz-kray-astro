-- ЗАПИСЬ в прод: назначить первичного владельца поместью «Поющие сердца» (household 177)
-- аккаунтом Дениса Станина (family 119, MAX). Выполнить ОДИН раз.
-- Заявку 3 (аккаунт 128, Telegram) одобрит сам Денис на /poselenie/moye-pomestie со входа через MAX.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/link-household-177.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 177 AND family_id = 119;
--   DELETE FROM household_owners WHERE household_id = 177 AND family_id = 119;

START TRANSACTION;

UPDATE households
SET family_id = 119
WHERE id = 177 AND family_id IS NULL;

INSERT INTO household_owners (household_id, family_id, created_at)
SELECT 177, 119, NOW() FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 177 AND family_id = 119)
  AND NOT EXISTS (SELECT 1 FROM household_owners WHERE family_id = 119);

COMMIT;

-- Проверка после записи
SELECT h.id AS household_id, h.estate_name, h.family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 177;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 177;
