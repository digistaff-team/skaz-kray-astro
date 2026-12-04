-- ЗАПИСЬ в прод: назначить первичных владельцев тремя поместьям без владельца.
--   household 138 «Процветания»        ← аккаунт 131 (Георгий Шахназаров), заявка 5 снимается
--   household 165 «Поместье Шишковских» ← аккаунт 134 (Владимир Шишковский), заявка 6 снимается
--   household 141 «Поместье Денисовых» ← аккаунт 136 (Сергей, Dss20), заявка 8 снимается
-- Основание: администратор подтвердил, что эти аккаунты принадлежат главам семей.
-- Заявка 7 (Ирина Денисова, аккаунт 113) НЕ трогается: её одобряет владелец 136 в приложении.
-- Уведомления в боте скрипт не шлёт. Выполнить ОДИН раз.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/link-heads-5-6-8.sql
--
-- Откат, если понадобится:
--   UPDATE households SET family_id = NULL WHERE (id, family_id) IN ((138,131),(165,134),(141,136));
--   DELETE FROM household_owners WHERE (household_id, family_id) IN ((138,131),(165,134),(141,136));
--   INSERT INTO household_join_requests (id, household_id, family_id, surname, created_at) VALUES
--     (5, 138, 131, 'Шахназаров', '2026-10-17 18:49:34'),
--     (6, 165, 134, 'Шишковский', '2026-10-17 20:44:50'),
--     (8, 141, 136, 'Денисов',    '2026-10-17 22:07:59');

START TRANSACTION;

UPDATE households SET family_id = 131 WHERE id = 138 AND family_id IS NULL;
UPDATE households SET family_id = 134 WHERE id = 165 AND family_id IS NULL;
UPDATE households SET family_id = 136 WHERE id = 141 AND family_id IS NULL;

INSERT INTO household_owners (household_id, family_id)
SELECT 138, 131 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 138 AND family_id = 131)
  AND NOT EXISTS (SELECT 1 FROM household_owners WHERE family_id = 131);

INSERT INTO household_owners (household_id, family_id)
SELECT 165, 134 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 165 AND family_id = 134)
  AND NOT EXISTS (SELECT 1 FROM household_owners WHERE family_id = 134);

INSERT INTO household_owners (household_id, family_id)
SELECT 141, 136 FROM DUAL
WHERE EXISTS (SELECT 1 FROM households WHERE id = 141 AND family_id = 136)
  AND NOT EXISTS (SELECT 1 FROM household_owners WHERE family_id = 136);

DELETE FROM household_join_requests
WHERE (id = 5 AND household_id = 138 AND family_id = 131)
   OR (id = 6 AND household_id = 165 AND family_id = 134)
   OR (id = 8 AND household_id = 141 AND family_id = 136);

COMMIT;

-- Проверка после записи
SELECT h.id AS household_id, h.estate_name, h.family_id AS primary_family_id, f.name AS primary_owner
FROM households h
LEFT JOIN families f ON f.id = h.family_id
WHERE h.id IN (138, 165, 141)
ORDER BY h.id;

SELECT o.household_id, o.family_id, f.name
FROM household_owners o
JOIN families f ON f.id = o.family_id
WHERE o.household_id IN (138, 165, 141)
ORDER BY o.household_id, o.family_id;

SELECT r.id AS request_id, r.household_id, r.family_id, f.name
FROM household_join_requests r
JOIN families f ON f.id = r.family_id
ORDER BY r.id;
