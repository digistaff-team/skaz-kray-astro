-- Только чтение: поиск аккаунта жителя (families) и его поместья/участка.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/find-tg-family.sql
-- Искомую строку меняем в первой строке ниже. Поиск без учёта регистра.

SET @q = 'Pixxel';

SET @like = CONCAT('%', @q, '%');

-- 1. Аккаунты, найденные по имени, Telegram-username или email
SELECT f.id AS family_id,
       f.name,
       f.telegram_id,
       f.telegram_username,
       f.email,
       f.status,
       f.role,
       f.created_at,
       f.approved_at
FROM families f
WHERE f.name LIKE @like
   OR f.telegram_username LIKE @like
   OR f.email LIKE @like
ORDER BY f.id;

-- 2. Поместья, к которым привязан каждый найденный аккаунт
--    primary = первичный владелец (households.family_id), owner = совладелец (household_owners)
SELECT f.id AS family_id,
       f.name AS account_name,
       f.telegram_id,
       f.telegram_username,
       'primary' AS link_type,
       h.id AS household_id,
       h.estate_name,
       h.glade,
       h.plot,
       h.status_raw
FROM families f
JOIN households h ON h.family_id = f.id
WHERE f.name LIKE @like
   OR f.telegram_username LIKE @like
   OR f.email LIKE @like

UNION ALL

SELECT f.id,
       f.name,
       f.telegram_id,
       f.telegram_username,
       'owner',
       h.id,
       h.estate_name,
       h.glade,
       h.plot,
       h.status_raw
FROM families f
JOIN household_owners o ON o.family_id = f.id
JOIN households h ON h.id = o.household_id
WHERE f.name LIKE @like
   OR f.telegram_username LIKE @like
   OR f.email LIKE @like
ORDER BY family_id, link_type;

-- 3. Списки рассылки, в которых состоит найденный аккаунт
SELECT f.id AS family_id,
       f.name AS account_name,
       l.id AS list_id,
       l.name AS list_name
FROM broadcast_list_members m
JOIN broadcast_lists l ON l.id = m.list_id
JOIN families f ON f.id = m.family_id
WHERE m.chat_id IS NULL
  AND (f.name LIKE @like OR f.telegram_username LIKE @like OR f.email LIKE @like)
ORDER BY f.id, l.name;
