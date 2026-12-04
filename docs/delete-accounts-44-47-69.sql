-- ЗАПИСЬ в прод: удалить три заблокированных аккаунта без связанных данных.
--   44  «Родное»   kirakatkova2302@yandex.ru
--   47  «Родное»   zitkovskiyvladimir@gmail.com
--   69  «свободно» ardelak@gmail.com
-- Проверка docs/check-delete-accounts-44-47-69.sql: связанных строк ни в одной таблице нет.
-- Удаляются только строки, у которых совпадают и id, и email. Ожидается 3 удалённые строки.
-- Выполнить ОДИН раз. Откат невозможен: при необходимости восстанавливайте из бэкапа.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/delete-accounts-44-47-69.sql

DELETE FROM families
WHERE (id = 44 AND email = 'kirakatkova2302@yandex.ru')
   OR (id = 47 AND email = 'zitkovskiyvladimir@gmail.com')
   OR (id = 69 AND email = 'ardelak@gmail.com');

SELECT ROW_COUNT() AS deleted_rows;

SELECT COUNT(*) AS left_of_three
FROM families
WHERE id IN (44, 47, 69);
