-- ЗАПИСЬ в прод: добавить аккаунт 132 (Жанна Альховская, ZhannaA888) совладельцем
-- поместья «Мечта» (household 139) — вторым входом рядом с аккаунтом 123. Объединения аккаунтов нет.
-- Основание: Сергей Альховский (первичный владелец, аккаунт 139) подтвердил решение администратору;
-- сам войти в портал не может. Заявки у аккаунта 132 нет, поэтому скрипт добавляет совладельца напрямую.
-- Уведомление в боте этот скрипт не шлёт — предупредите Жанну сами.
-- Выполнить ОДИН раз. Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/add-owner-132.sql
--
-- Откат, если понадобится:
--   DELETE FROM household_owners WHERE household_id = 139 AND family_id = 132;

START TRANSACTION;

-- Снять прежние привязки аккаунта 132 (как detachAccount)
UPDATE households SET family_id = NULL WHERE family_id = 132;
DELETE FROM household_owners WHERE family_id = 132;

-- Добавить совладельца; только если первичный владелец 139 на месте
INSERT INTO household_owners (household_id, family_id)
SELECT 139, 132 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 139 AND family_id = 139);

COMMIT;

-- Проверка после записи
SELECT o.household_id, o.family_id, f.name, f.telegram_username
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id = 139
ORDER BY o.family_id;
