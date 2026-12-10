<?php
declare(strict_types=1);

/**
 * Массовое редактирование или удаление сообщений, отправленных ботами.
 *
 * Запуск:
 *   php bin/bot-edit-messages.php --type=meeting_notify --date=2026-12-07 --text="Новый текст"
 *   php bin/bot-edit-messages.php --type=task_notify --task-id=123 --delete
 *   php bin/bot-edit-messages.php --type=duty_notify --date=2026-12-01 --text="Обновлённый текст"
 *
 * Флаги:
 *   --type=...      Тип сообщения (meeting_notify, duty_notify, task_notify, auto, edit)
 *   --date=YYYY-MM-DD  Ограничение по дате отправки (sent_at >= date)
 *   --task-id=N    Для task_notify: фильтр по task_id в payload
 *   --text="..."   Новый текст для редактирования (если не задан — удаление)
 *   --delete       Удалить сообщения вместо редактирования
 *   --dry-run      Только показать, что бы сделали, не меняя ничего
 */
require __DIR__ . '/../vendor/autoload.php';
require __DIR__ . '/../src/timezone.php';

use SkazResidents\{Config, Database, TelegramBot, MaxBot, Env, Repository\BotOutboxRepository};

$type = '';
$dateFrom = '';
$taskId = 0;
$newText = '';
$delete = false;
$dryRun = false;

foreach ($argv as $arg) {
    if (str_starts_with($arg, '--type=')) { $type = substr($arg, 7); }
    elseif (str_starts_with($arg, '--date=')) { $dateFrom = substr($arg, 7); }
    elseif (str_starts_with($arg, '--task-id=')) { $taskId = (int) substr($arg, 10); }
    elseif (str_starts_with($arg, '--text=')) { $newText = substr($arg, 7); }
    elseif ($arg === '--delete') { $delete = true; }
    elseif ($arg === '--dry-run') { $dryRun = true; }
}

if ($type === '') {
    echo "Укажите --type=meeting_notify|duty_notify|task_notify|auto|edit\n";
    exit(1);
}
if ($newText === '' && !$delete) {
    echo "Укажите --text=\"Новый текст\" или флаг --delete\n";
    exit(1);
}

Env::load(__DIR__ . '/../config/.env');
Config::load(__DIR__ . '/../config/config.php');
Database::connect(Config::get('db'));

$tgToken = (string) (Config::get('telegram')['bot_token'] ?? '');
$maxCfg  = Config::get('max');
$maxToken = is_array($maxCfg) ? (string) ($maxCfg['bot_token'] ?? '') : '';
if ($maxToken === '') { $maxToken = (string) (getenv('SKAZKRAY_MAX_BOT_TOKEN') ?: ''); }

$outbox = new BotOutboxRepository();
$rows = $outbox->findByType($type, $dateFrom);

if ($taskId > 0) {
    $rows = array_filter($rows, fn($r) => ($r['payload']['task_id'] ?? 0) === $taskId);
}

$log = static function (string $m): void { echo '[' . gmdate('Y-m-d H:i:s') . " UTC] {$m}\n"; };

$log("Найдено сообщений: " . count($rows) . " (type=$type" . ($dateFrom ? ", date>=$dateFrom" : "") . ($taskId ? ", task_id=$taskId" : "") . ")");

$edited = 0; $deleted = 0; $failed = 0;

foreach ($rows as $row) {
    $platform = $row['platform'];
    $chatId = $row['chat_id'];
    $msgId = $row['message_id'];

    if ($dryRun) {
        $action = $delete ? 'DELETE' : 'EDIT';
        $log("[$action] $platform chat=$chatId msg=$msgId");
        continue;
    }

    $ok = false;
    if ($platform === 'telegram' && $tgToken !== '') {
        if ($delete) {
            $ok = TelegramBot::deleteMessage($tgToken, $chatId, $msgId);
        } else {
            $ok = TelegramBot::editMessage($tgToken, $chatId, $msgId, $newText, 'HTML');
        }
    } elseif ($platform === 'max' && $maxToken !== '') {
        if ($delete) {
            $ok = MaxBot::deleteMessage($maxToken, $chatId, $msgId);
        } else {
            $ok = MaxBot::editMessage($maxToken, $chatId, $msgId, $newText);
        }
    }

    if ($ok) {
        if ($delete) { $deleted++; $log("Удалено: $platform chat=$chatId msg=$msgId"); }
        else { $edited++; $log("Отредактировано: $platform chat=$chatId msg=$msgId"); }
    } else {
        $failed++;
        $log("ОШИБКА: $platform chat=$chatId msg=$msgId");
    }
}

$log("Итого: отредактировано $edited, удалено $deleted, ошибок $failed");