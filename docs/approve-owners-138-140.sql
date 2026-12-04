-- ЗАПИСЬ в прод: совладельцы занятых поместий.
--   138 (tatiana_s_doc, «ТС») → 146 «Поместье Скрипников» (первичный владелец 92, Сергей Скрипник)
--   140 (kislova_astro, Екатерина Кислова) → 159 «Счастливое» (первичный владелец 93, Сергей Кислов)
-- Логика та же, что у approve-join-102.sql (ProfileController::approveJoin mode=owner → joinAsOwner):
-- первичный владелец не меняется, добавляется только строка в household_owners.
-- ВАЖНО: запускать только после подтверждения первичными владельцами (92 и 93).
-- Если кто-то не подтвердил, удалите его блок целиком до запуска.
-- Блоки защищены: если аккаунт уже привязан где-либо, или первичный владелец не совпадает, блок ничего не меняет.
-- Уведомления в боте этот скрипт не шлёт — предупредите жителей сами.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/approve-owners-138-140.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 146 AND family_id = 138;
--   DELETE FROM household_owners WHERE household_id = 159 AND family_id = 140;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id IN (146, 159);

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id IN (146, 159) OR o.family_id IN (138, 140)
ORDER BY o.household_id, o.family_id;

START TRANSACTION;

-- 138 ТС → 146 (первичный владелец должен быть 92)
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 146 AND family_id = 92) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 138) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 138) = 0;
INSERT INTO household_owners (household_id, family_id) SELECT 146, 138 FROM DUAL WHERE @ok;

-- 140 Екатерина Кислова → 159 (первичный владелец должен быть 93)
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 159 AND family_id = 93) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 140) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 140) = 0;
INSERT INTO household_owners (household_id, family_id) SELECT 159, 140 FROM DUAL WHERE @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id IN (146, 159)
ORDER BY o.household_id, o.family_id;
