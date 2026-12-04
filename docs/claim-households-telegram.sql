-- ЗАПИСЬ в прод: первичная привязка Telegram-аккаунтов владельцев к свободным поместьям.
--   99 «Дмитрий Мира NeiroCoach?» (Рыбин Дмитрий) → 145 «Поместье Рыбиных»
--   104 «Радосвет» (Радосвет Ярослав) → 143 «Поместье Радосвета»
--   100 «Алексей Грушко» → 161 «Дубы колдуны» (Поместье Грушко)
-- Администратор указал, какой аккаунт кому принадлежит.
-- Каждый блок защищён: поместье должно быть свободно, аккаунт не привязан нигде.
-- Если условие не выполнено, блок ничего не меняет.
-- Уведомления в боте этот скрипт не шлёт — предупредите владельцев сами.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-households-telegram.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE id = 145 AND family_id = 99;
--   DELETE FROM household_owners WHERE household_id = 145 AND family_id = 99;
--   UPDATE households SET family_id = NULL WHERE id = 143 AND family_id = 104;
--   DELETE FROM household_owners WHERE household_id = 143 AND family_id = 104;
--   UPDATE households SET family_id = NULL WHERE id = 161 AND family_id = 100;
--   DELETE FROM household_owners WHERE household_id = 161 AND family_id = 100;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT h.id AS household_id, h.estate_name, h.family_id
FROM households h
WHERE h.id IN (143, 145, 161)
ORDER BY h.id;

START TRANSACTION;

-- 99 → 145 Поместье Рыбиных
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 145 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 99) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 99) = 0;
UPDATE households SET family_id = 99 WHERE id = 145 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 145, 99 FROM DUAL WHERE @ok;

-- 104 → 143 Поместье Радосвета
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 143 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 104) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 104) = 0;
UPDATE households SET family_id = 104 WHERE id = 143 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 143, 104 FROM DUAL WHERE @ok;

-- 100 → 161 Дубы колдуны (Поместье Грушко)
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 161 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 100) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 100) = 0;
UPDATE households SET family_id = 100 WHERE id = 161 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 161, 100 FROM DUAL WHERE @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id IN (143, 145, 161)
ORDER BY h.id;
