-- Только чтение: что привязано к аккаунтам 44, 47, 69 перед удалением.
-- Пустой результат по таблице = связанных строк нет. Строки с n > 0 = удаление
-- сотрёт их каскадом (ON DELETE CASCADE) или они останутся сиротами.
-- Запуск на сервере (abconsult), из корня репозитория:
--   ssh abconsult "mysql skazkray_residents -t" < docs/check-delete-accounts-44-47-69.sql

SELECT 'families' AS tbl, id AS fid, name AS info, status AS n FROM families WHERE id IN (44, 47, 69)
UNION ALL SELECT 'diary_entries', family_id, '', COUNT(*) FROM diary_entries WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'products', family_id, '', COUNT(*) FROM products WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'tools', family_id, '', COUNT(*) FROM tools WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'tool_loans (borrower)', borrower_id, '', COUNT(*) FROM tool_loans WHERE borrower_id IN (44, 47, 69) GROUP BY borrower_id
UNION ALL SELECT 'books', family_id, '', COUNT(*) FROM books WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'book_loans (borrower)', borrower_id, '', COUNT(*) FROM book_loans WHERE borrower_id IN (44, 47, 69) GROUP BY borrower_id
UNION ALL SELECT 'trips (driver)', driver_id, '', COUNT(*) FROM trips WHERE driver_id IN (44, 47, 69) GROUP BY driver_id
UNION ALL SELECT 'trip_bookings (passenger)', passenger_id, '', COUNT(*) FROM trip_bookings WHERE passenger_id IN (44, 47, 69) GROUP BY passenger_id
UNION ALL SELECT 'deliveries (requester)', requester_id, '', COUNT(*) FROM deliveries WHERE requester_id IN (44, 47, 69) GROUP BY requester_id
UNION ALL SELECT 'deliveries (carrier)', carrier_id, '', COUNT(*) FROM deliveries WHERE carrier_id IN (44, 47, 69) GROUP BY carrier_id
UNION ALL SELECT 'purchases (organizer)', organizer_id, '', COUNT(*) FROM purchases WHERE organizer_id IN (44, 47, 69) GROUP BY organizer_id
UNION ALL SELECT 'purchase_orders', family_id, '', COUNT(*) FROM purchase_orders WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'password_resets', family_id, '', COUNT(*) FROM password_resets WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'households (primary)', family_id, estate_name, COUNT(*) FROM households WHERE family_id IN (44, 47, 69) GROUP BY family_id, estate_name
UNION ALL SELECT 'household_owners', family_id, '', COUNT(*) FROM household_owners WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'household_join_requests', family_id, '', COUNT(*) FROM household_join_requests WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'broadcast_list_members', family_id, '', COUNT(*) FROM broadcast_list_members WHERE family_id IN (44, 47, 69) GROUP BY family_id
UNION ALL SELECT 'telegram_messages', family_id, '', COUNT(*) FROM telegram_messages WHERE family_id IN (44, 47, 69) GROUP BY family_id;
