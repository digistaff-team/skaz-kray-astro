-- ТОЛЬКО ЧТЕНИЕ: свободные поместья и участки (без первичного владельца).
-- Сопоставлять с аккаунтами из check-unlinked-accounts.sql по названию и фамилии.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-free-households.sql

SELECT h.id AS household_id, h.estate_name, h.claim_surname,
       (SELECT COUNT(*) FROM residents r WHERE r.household_id = h.id) AS residents,
       (SELECT COUNT(*) FROM household_join_requests j WHERE j.household_id = h.id) AS join_requests,
       (SELECT COUNT(*) FROM household_owners o WHERE o.household_id = h.id) AS owners
FROM households h
WHERE h.family_id IS NULL
ORDER BY h.id;
