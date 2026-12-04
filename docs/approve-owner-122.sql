-- ЗАПИСЬ в прод: совладелец занятого поместья.
--   122 «Дмитрий Науменко» (MAX) → 210 «Поместье Науменко» (первичный владелец 144)
-- Логика та же, что у approve-owners-138-140.sql (joinAsOwner): первичный владелец не меняется,
-- добавляется только строка в household_owners.
-- ВАЖНО: запускать только после подтверждения первичным владельцем (144).
-- Блок защищён: если аккаунт уже привязан где-либо или первичный владелец не 144, ничего не меняет.
-- Уведомления в боте этот скрипт не шлёт — предупредите владельцев сами.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-owner-122.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 210 AND family_id = 122;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id = 210;

START TRANSACTION;

SET @ok := (SELECT COUNT(*) FROM households WHERE id = 210 AND family_id = 144) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 122) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 122) = 0;
INSERT INTO household_owners (household_id, family_id) SELECT 210, 122 FROM DUAL WHERE @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 210
ORDER BY o.family_id;
