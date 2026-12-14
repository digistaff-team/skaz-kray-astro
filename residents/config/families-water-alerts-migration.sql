-- Личная подписка на алерты уровня воды Шебш (панель с капелькой в приложении).
-- Колонка в families: 0 = не слать личные алерты (по умолчанию), 1 = слать.
-- Чек-бокс «Получать уведомления» в модалке уровня воды пишет именно её
-- (WaterLevelController::toggleAlerts), а WaterAlert при отправке выбирает
-- активные семьи с wants_water_alerts = 1.
-- Прод-БД уничтожена вместе с сервером abconsult — миграция нужна для истории
-- и для PHPUnit (SQLite-зеркало tests/schema.sqlite.sql).

ALTER TABLE families
    ADD COLUMN wants_water_alerts TINYINT(1) NOT NULL DEFAULT 0 AFTER role;
