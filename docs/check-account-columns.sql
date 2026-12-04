-- ТОЛЬКО ЧТЕНИЕ: только имена колонок таблицы families (без данных и секретов).
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-account-columns.sql

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'families'
ORDER BY ordinal_position;
