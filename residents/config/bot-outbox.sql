-- Хранение message_id исходящих сообщений ботов для последующего редактирования/удаления
CREATE TABLE IF NOT EXISTS `bot_outbox` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `platform` ENUM('telegram','max') NOT NULL,
    `chat_id` VARCHAR(64) NOT NULL,
    `message_id` VARCHAR(64) NOT NULL,
    `type` VARCHAR(64) NOT NULL,
    `payload` JSON NULL,
    `sent_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_type_date` (`type`, `sent_at`),
    KEY `idx_chat_msg` (`chat_id`, `message_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;