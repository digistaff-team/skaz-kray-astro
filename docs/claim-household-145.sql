-- ЗАПИСЬ в прод: аккаунт 99 «Дмитрий Мира NeiroCoach?» (Telegram, Рыбин Дмитрий)
-- становится первичным владельцем «Поместья Рыбиных» (household 145).
-- Логика та же, что у claim-household-143.sql.
-- Блок защищён: поместье должно быть свободно и аккаунт не привязан нигде.
-- Если условие не выполнено, скрипт ничего не меняет.
-- Выполнить ОДИН раз. Уведомление в боте этот скрипт не шлёт — предупредите владельца сами.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-household-145.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 145 AND family_id = 99;
--   DELETE FROM household_owners WHERE household_id = 145 AND family_id = 99;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id
FROM households h
WHERE h.id = 145;

SELECT f.id AS family_id, f.name, f.status,
       (SELECT COUNT(*) FROM households h WHERE h.family_id = f.id) AS primary_of,
       (SELECT COUNT(*) FROM household_owners o WHERE o.family_id = f.id) AS owner_of
FROM families f
WHERE f.id = 99;

START TRANSACTION;

SET @ok := (SELECT COUNT(*) FROM households WHERE id = 145 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 99) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 99) = 0;
UPDATE households SET family_id = 99 WHERE id = 145 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 145, 99 FROM DUAL WHERE @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 145;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 145;
