-- Только чтение: сколько поместий привязаны к аккаунтам с Telegram.
-- Связь поместья с аккаунтом — либо households.family_id (первичный владелец),
-- либо строка в household_owners (совладелец).
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/count-tg-estates.sql

-- 1. Сводка по поместьям и аккаунтам
WITH owner_links AS (
    SELECT household_id, family_id FROM household_owners
    UNION
    SELECT id AS household_id, family_id FROM households WHERE family_id IS NOT NULL
)
SELECT
    (SELECT COUNT(*) FROM households) AS households_total,
    COUNT(DISTINCT ol.household_id) AS households_linked_to_any_account,
    COUNT(DISTINCT CASE WHEN f.telegram_id IS NOT NULL THEN ol.household_id END) AS households_with_telegram_owner,
    COUNT(DISTINCT CASE WHEN f.telegram_id IS NULL AND f.max_user_id IS NULL THEN ol.household_id END) AS households_with_email_only_owner,
    COUNT(DISTINCT ol.family_id) AS owner_accounts_total,
    COUNT(DISTINCT CASE WHEN f.telegram_id IS NOT NULL THEN ol.family_id END) AS owner_accounts_telegram
FROM owner_links ol
JOIN families f ON f.id = ol.family_id;

-- 2. Поместья, где есть Telegram-владелец: сколько с ним только один владелец и сколько с несколькими
WITH owner_links AS (
    SELECT household_id, family_id FROM household_owners
    UNION
    SELECT id AS household_id, family_id FROM households WHERE family_id IS NOT NULL
),
tg_owners AS (
    SELECT ol.household_id, COUNT(DISTINCT ol.family_id) AS owners_total,
           COUNT(DISTINCT CASE WHEN f.telegram_id IS NOT NULL THEN ol.family_id END) AS owners_tg
    FROM owner_links ol
    JOIN families f ON f.id = ol.family_id
    GROUP BY ol.household_id
)
SELECT
    COUNT(CASE WHEN owners_tg > 0 THEN 1 END) AS households_with_tg,
    COUNT(CASE WHEN owners_tg > 0 AND owners_total = 1 THEN 1 END) AS tg_single_owner,
    COUNT(CASE WHEN owners_tg > 0 AND owners_total > 1 THEN 1 END) AS tg_multiple_owners
FROM tg_owners;
