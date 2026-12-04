-- ЗАПИСЬ в прод: исправление расхождения у «Поместья Талисман» (household 157).
-- Аккаунт 103 «Ольга ?» (Telegram, OlgaMus08) уже есть в household_owners для 157,
-- но households.family_id у 157 пустой, поэтому поместье числится свободным.
-- Скрипт ставит 103 первичным владельцем 157. Строка в household_owners не дублируется.
-- Блок защищён: строка-владелец должна быть ровно одна, аккаунт не должен быть
-- первичным владельцем или совладельцем другого поместья, у 157 не должно быть первичного.
-- Если условие не выполнено, скрипт ничего не меняет.
-- Уведомления в боте этот скрипт не шлёт — предупредите владельца сами.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-household-157.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 157 AND family_id = 103;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id
FROM households h
WHERE h.id = 157;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 157 OR o.family_id = 103;

START TRANSACTION;

SET @ok := (SELECT COUNT(*) FROM households WHERE id = 157 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM household_owners WHERE household_id = 157 AND family_id = 103) = 1
        AND (SELECT COUNT(*) FROM household_owners WHERE household_id = 157) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 103) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 103) = 1;
UPDATE households SET family_id = 103 WHERE id = 157 AND @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 157;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 157;
