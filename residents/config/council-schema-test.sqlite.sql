-- Хранение message_id исходящих сообщений ботов для последующего редактирования/удаления
CREATE TABLE IF NOT EXISTS `bot_outbox` (
    `id` INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    `platform` TEXT NOT NULL CHECK (platform IN ('telegram','max')),
    `chat_id` TEXT NOT NULL,
    `message_id` TEXT NOT NULL,
    `type` TEXT NOT NULL,
    `payload` TEXT NULL,
    `sent_at` TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS `idx_bot_outbox_type_date` ON `bot_outbox` (`type`, `sent_at`);
CREATE INDEX IF NOT EXISTS `idx_bot_outbox_chat_msg` ON `bot_outbox` (`chat_id`, `message_id`);