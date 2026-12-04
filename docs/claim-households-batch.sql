-- ЗАПИСЬ в прод: первичная привязка аккаунтов к свободным поместьям.
-- Сопоставление по названию (см. check-unlinked-accounts.sql и check-free-households.sql).
-- ВАЖНО: блок выполняется только для тех, кто подтвердил привязку.
-- Для каждого человека, который НЕ подтвердил, удалите его блок целиком до запуска.
--
-- Каждый блок защищён условиями: поместье должно быть свободно (family_id IS NULL),
-- аккаунт не должен быть первичным владельцем или совладельцем нигде.
-- Если условие не выполнено, блок ничего не меняет.
--
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/claim-households-batch.sql
--
-- Откат, если понадобится (по каждой паре household/account из списка):
--   UPDATE households SET family_id = NULL WHERE id = <household> AND family_id = <account>;
--   DELETE FROM household_owners WHERE household_id = <household> AND family_id = <account>;

-- ПРОВЕРКА ДО ЗАПИСИ (только чтение)
SELECT h.id AS household_id, h.estate_name, h.family_id
FROM households h
WHERE h.id IN (120, 122, 127, 130, 133, 135, 137, 140, 147, 160, 171)
ORDER BY h.id;

SELECT f.id AS family_id, f.name,
       (SELECT COUNT(*) FROM households h WHERE h.family_id = f.id) AS primary_of,
       (SELECT COUNT(*) FROM household_owners o WHERE o.family_id = f.id) AS owner_of
FROM families f
WHERE f.id IN (20, 21, 23, 25, 27, 28, 30, 33, 39, 57, 67)
ORDER BY f.id;

START TRANSACTION;

-- 20 Мельников Андрей → 120 Поместье Мельниковых
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 120 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 20) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 20) = 0;
UPDATE households SET family_id = 20 WHERE id = 120 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 120, 20 FROM DUAL WHERE @ok;

-- 21 Мазепа Владимир → 122 Поместье Мазепы
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 122 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 21) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 21) = 0;
UPDATE households SET family_id = 21 WHERE id = 122 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 122, 21 FROM DUAL WHERE @ok;

-- 23 Стерхов Николай → 127 Поместье Стерховых
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 127 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 23) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 23) = 0;
UPDATE households SET family_id = 23 WHERE id = 127 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 127, 23 FROM DUAL WHERE @ok;

-- 25 Горев Алексей → 130 Поместье Горевых
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 130 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 25) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 25) = 0;
UPDATE households SET family_id = 25 WHERE id = 130 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 130, 25 FROM DUAL WHERE @ok;

-- 27 Ура → 133 Ура
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 133 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 27) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 27) = 0;
UPDATE households SET family_id = 27 WHERE id = 133 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 133, 27 FROM DUAL WHERE @ok;

-- 28 Рассвет → 135 Рассвет
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 135 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 28) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 28) = 0;
UPDATE households SET family_id = 28 WHERE id = 135 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 135, 28 FROM DUAL WHERE @ok;

-- 30 Вишневый Сад → 137 Вишневый Сад
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 137 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 30) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 30) = 0;
UPDATE households SET family_id = 30 WHERE id = 137 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 137, 30 FROM DUAL WHERE @ok;

-- 33 Отрада → 140 Отрада
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 140 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 33) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 33) = 0;
UPDATE households SET family_id = 33 WHERE id = 140 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 140, 33 FROM DUAL WHERE @ok;

-- 39 Беккер Андрей → 147 Поместье Беккеров
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 147 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 39) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 39) = 0;
UPDATE households SET family_id = 39 WHERE id = 147 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 147, 39 FROM DUAL WHERE @ok;

-- 57 Лучистое сердце → 160 Лучистое сердце
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 160 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 57) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 57) = 0;
UPDATE households SET family_id = 57 WHERE id = 160 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 160, 57 FROM DUAL WHERE @ok;

-- 67 Поместье Малиновских → 171 Поместье Малиновских
SET @ok := (SELECT COUNT(*) FROM households WHERE id = 171 AND family_id IS NULL) = 1
        AND (SELECT COUNT(*) FROM households WHERE family_id = 67) = 0
        AND (SELECT COUNT(*) FROM household_owners WHERE family_id = 67) = 0;
UPDATE households SET family_id = 67 WHERE id = 171 AND @ok;
INSERT INTO household_owners (household_id, family_id) SELECT 171, 67 FROM DUAL WHERE @ok;

COMMIT;

-- ПРОВЕРКА ПОСЛЕ ЗАПИСИ
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id IN (120, 122, 127, 130, 133, 135, 137, 140, 147, 160, 171)
ORDER BY h.id;
