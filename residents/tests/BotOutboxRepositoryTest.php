<?php
declare(strict_types=1);

namespace SkazResidents\Tests;

use SkazResidents\{Database, Config, Env};
use SkazResidents\Repository\BotOutboxRepository;
use PHPUnit\Framework\TestCase;

final class BotOutboxRepositoryTest extends TestCase
{
    private BotOutboxRepository $repo;

    protected function setUp(): void
    {
        Env::load(__DIR__ . '/../config/.env');
        Config::load(__DIR__ . '/../config/config.php');
        Database::connect(Config::get('db'));
        $this->repo = new BotOutboxRepository();

        // Чистим таблицу перед каждым тестом
        Database::pdo()->exec("DELETE FROM bot_outbox");
    }

    public function test_record_and_find_by_type(): void
    {
        $this->repo->record('telegram', '123456', '789', 'meeting_notify', ['text' => 'Тест']);
        $this->repo->record('max', '987654', '321', 'meeting_notify', ['text' => 'Тест MAX']);
        $this->repo->record('telegram', '111222', '333', 'task_notify', ['text' => 'Задача', 'task_id' => 42]);

        $rows = $this->repo->findByType('meeting_notify');
        $this->assertCount(2, $rows);
        foreach ($rows as $row) {
            $this->assertArrayHasKey('chat_id', $row);
            $this->assertArrayHasKey('message_id', $row);
            $this->assertArrayHasKey('platform', $row);
            $this->assertArrayHasKey('payload', $row);
            $this->assertEquals('meeting_notify', $row['payload']['text'] === 'Тест' || $row['payload']['text'] === 'Тест MAX' ? 'meeting_notify' : 'other');
        }

        $taskRows = $this->repo->findByType('task_notify');
        $this->assertCount(1, $taskRows);
        $this->assertEquals(42, $taskRows[0]['payload']['task_id']);
    }

    public function test_find_by_type_with_date_filter(): void
    {
        $this->repo->record('telegram', '123', '456', 'meeting_notify', ['text' => 'Старый']);
        // Небольшая пауза чтобы sent_at отличался
        sleep(1);
        $this->repo->record('telegram', '123', '457', 'meeting_notify', ['text' => 'Новый']);

        $today = date('Y-m-d');
        $rows = $this->repo->findByType('meeting_notify', $today);
        $this->assertCount(2, $rows); // оба за сегодня

        $tomorrow = date('Y-m-d', strtotime('+1 day'));
        $rows = $this->repo->findByType('meeting_notify', $tomorrow);
        $this->assertCount(0, $rows); // завтра ещё ничего нет
    }

    public function test_payload_null_handling(): void
    {
        $this->repo->record('telegram', '111', '222', 'auto', null);
        $rows = $this->repo->findByType('auto');
        $this->assertCount(1, $rows);
        $this->assertNull($rows[0]['payload']);
    }
}