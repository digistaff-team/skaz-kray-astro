<?php
declare(strict_types=1);
namespace SkazResidents\Repository;

use SkazResidents\Database;

/**
 * Хранение message_id исходящих сообщений ботов (Telegram/MAX)
 * для последующего редактирования или удаления.
 */
final class BotOutboxRepository
{
    public function record(string $platform, string $chatId, string $messageId, string $type, ?array $payload = null): void
    {
        $pdo = Database::pdo();
        $pdo->prepare(
            "INSERT INTO bot_outbox (platform, chat_id, message_id, type, payload) VALUES (?,?,?,?,?)"
        )->execute([
            $platform,
            $chatId,
            $messageId,
            $type,
            $payload ? json_encode($payload, JSON_UNESCAPED_UNICODE) : null,
        ]);
    }

    /**
     * @return array<int, array{chat_id:string, message_id:string, platform:string, payload:array|null}>
     */
    public function findByType(string $type, string $dateFrom = ''): array
    {
        $pdo = Database::pdo();
        $sql = "SELECT chat_id, message_id, platform, payload FROM bot_outbox WHERE type = ?";
        $params = [$type];
        if ($dateFrom !== '') {
            $sql .= " AND sent_at >= ?";
            $params[] = $dateFrom;
        }
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        foreach ($rows as &$row) {
            $row['payload'] = $row['payload'] !== null ? json_decode($row['payload'], true) : null;
        }
        return $rows;
    }
}