-- Только чтение: возможные дубли аккаунтов одного человека.
-- Группировка по первым двум словам имени (имя + фамилия). Совпадение не доказывает
-- дубль: проверяйте вручную (разные люди с одинаковым именем тоже попадут).
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/find-duplicate-accounts.sql

SELECT f.id AS family_id,
       f.name,
       f.email,
       f.telegram_username,
       f.telegram_id,
       f.max_user_id,
       f.status,
       (SELECT GROUP_CONCAT(h.id) FROM households h WHERE h.family_id = f.id) AS primary_households,
       (SELECT GROUP_CONCAT(o.household_id) FROM household_owners o WHERE o.family_id = f.id) AS co_owner_households,
       (SELECT GROUP_CONCAT(r.household_id) FROM household_join_requests r WHERE r.family_id = f.id) AS pending_requests
FROM families f
WHERE SUBSTRING_INDEX(TRIM(f.name), ' ', 2) IN (
    SELECT key_name FROM (
        SELECT SUBSTRING_INDEX(TRIM(name), ' ', 2) AS key_name
        FROM families
        WHERE name IS NOT NULL AND TRIM(name) <> ''
        GROUP BY key_name
        HAVING COUNT(*) > 1
    ) d
)
ORDER BY SUBSTRING_INDEX(TRIM(f.name), ' ', 2), f.id;
