-- ЗАПИСЬ в прод: новый житель «Годлевская Ольга» во второй строке «Участка Годлевских» (household 125).
-- Аккаунт 124 «Ольга» (Telegram, Laitysa) уже привязан к участку как первичный владелец.
-- Это отдельная запись жителя, не аккаунт. Остальные поля — значения по умолчанию.
-- Блок защищён: в участке должен быть ровно один житель, и такой «Годлевская Ольга» ещё не добавлен.
-- Если условие не выполнено, скрипт ничего не меняет.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/add-resident-125-olga.sql
--
-- Откат, если понадобится:
--   DELETE FROM residents WHERE household_id = 125 AND full_name = 'Годлевская Ольга' AND sort = 2;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT r.id AS resident_id, r.household_id, r.full_name, r.sort
FROM residents r
WHERE r.household_id = 125
ORDER BY r.sort, r.id;

START TRANSACTION;

SET @ok := (SELECT COUNT(*) FROM residents WHERE household_id = 125) = 1
        AND (SELECT COUNT(*) FROM residents WHERE household_id = 125 AND full_name = 'Годлевская Ольга') = 0;
INSERT INTO residents (household_id, full_name, sort)
SELECT 125, 'Годлевская Ольга', 2 FROM DUAL WHERE @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT r.id AS resident_id, r.household_id, r.full_name, r.sort
FROM residents r
WHERE r.household_id = 125
ORDER BY r.sort, r.id;
