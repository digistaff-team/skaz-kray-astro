<?php
declare(strict_types=1);
namespace SkazResidents;

use SkazResidents\Service\TelegramOutbox;
use SkazResidents\Repository\BotOutboxRepository;

/**
 * Минимальный отправитель сообщений через Telegram Bot API (@SkazKray_bot).
 * Используется для рассылки уведомлений членам совета (bin/council-meeting-notify.php).
 */
final class TelegramBot
{
    /**
     * Отправить текстовое сообщение пользователю: возвращает message_id
     * отправленного сообщения или null при ошибке. Доступ к api.telegram.org с
     * сервера бывает нестабилен (таймауты) — до 3 попыток.
     * $parseMode — 'HTML'|'MarkdownV2'|null; $replyMarkup — JSON inline-клавиатуры.
     *
     * message_id возвращаем сразу: по нему позже переписывают/удаляют сообщение
     * (см. {@see sendMessageId}) — у ботов нет метода «удалить последнее»,
     * удаление/правка требуют точный message_id.
     */
    public static function sendMessage(string $botToken, string $chatId, string $text, ?string $parseMode = null, ?string $replyMarkup = null): ?int
    {
        if ($botToken === '' || $chatId === '') { return null; }

        $url = 'https://api.telegram.org/bot' . $botToken . '/sendMessage';
        $params = [
            'chat_id'                  => $chatId,
            'text'                     => $text,
            'disable_web_page_preview' => '1',
        ];
        if ($parseMode !== null)   { $params['parse_mode']   = $parseMode; }
        if ($replyMarkup !== null) { $params['reply_markup'] = $replyMarkup; }
        $payload = http_build_query($params);

        for ($attempt = 1; $attempt <= 3; $attempt++) {
            $raw = self::httpPost($url, $payload);
            if ($raw !== null) {
                $data = json_decode($raw, true);
                if (is_array($data) && !empty($data['ok'])) {
                    $messageId = (int) ($data['result']['message_id'] ?? 0);
                    if ($messageId > 0) {
                        // Автоматически записываем в outbox для последующего редактирования/удаления
                        (new BotOutboxRepository())->record('telegram', $chatId, (string)$messageId, 'auto', ['text' => $text]);
                    }
                    return $messageId ?: null;
                }
                // Ответ есть, но не ок (403/400 и т.п.) — повтор не поможет.
                error_log('TelegramBot::sendMessage не ок для ' . $chatId . ': ' . mb_substr((string) $raw, 0, 200));
                return null;
            }
            if ($attempt < 3) { sleep(2); }   // сетевой сбой — пробуем ещё
        }
        return null;
    }

    /**
     * То же, что {@see sendMessage}: оставлено для явных мест, которым важен
     * message_id (пометка «я это отправлял, чтобы потом переписать/удалить»).
     */
    public static function sendMessageId(string $botToken, string $chatId, string $text, ?string $parseMode = null, ?string $replyMarkup = null): ?int
    {
        return self::sendMessage($botToken, $chatId, $text, $parseMode, $replyMarkup);
    }

    /**
     * Закрепить сообщение в чате. Бот должен быть админом группы с правом
     * закрепления; disable_notification — чтобы закреп не будил всех участников.
     */
    public static function pinMessage(string $botToken, string $chatId, int $messageId, bool $silent = true): bool
    {
        if ($botToken === '' || $chatId === '') { return false; }
        $raw = self::httpPost('https://api.telegram.org/bot' . $botToken . '/pinChatMessage', http_build_query([
            'chat_id'              => $chatId,
            'message_id'           => $messageId,
            'disable_notification' => $silent ? '1' : '0',
        ]));
        $data = $raw !== null ? json_decode($raw, true) : null;
        if (is_array($data) && !empty($data['ok'])) { return true; }
        error_log('TelegramBot::pinMessage не ок для ' . $chatId . ': ' . mb_substr((string) $raw, 0, 200));
        return false;
    }

    /** Снять закрепление сообщения (старый закреп при замене — не удаляем, а откалываем). */
    public static function unpinMessage(string $botToken, string $chatId, int $messageId): bool
    {
        if ($botToken === '' || $chatId === '') { return false; }
        $raw = self::httpPost('https://api.telegram.org/bot' . $botToken . '/unpinChatMessage', http_build_query([
            'chat_id'    => $chatId,
            'message_id' => $messageId,
        ]));
        $data = $raw !== null ? json_decode($raw, true) : null;
        if (is_array($data) && !empty($data['ok'])) { return true; }
        error_log('TelegramBot::unpinMessage не ок для ' . $chatId . ': ' . mb_substr((string) $raw, 0, 200));
        return false;
    }

    /**
     * Права бота в чате (getChatMember по самому себе) — чтобы заранее сказать,
     * сможет ли он закрепить сообщение, а не выяснять это по ошибке.
     * @return array<string,mixed>|null
     */
    public static function myChatMember(string $botToken, string $chatId, int $botId): ?array
    {
        $raw = self::httpPost('https://api.telegram.org/bot' . $botToken . '/getChatMember', http_build_query([
            'chat_id' => $chatId,
            'user_id' => $botId,
        ]));
        $data = $raw !== null ? json_decode($raw, true) : null;
        return is_array($data) && !empty($data['ok']) ? (array) $data['result'] : null;
    }

    /** Ответить на нажатие inline-кнопки (обязательно, иначе у пользователя «часики»). */
    public static function answerCallback(string $botToken, string $callbackId, string $text = ''): void
    {
        if ($botToken === '' || $callbackId === '') { return; }
        self::httpPost(
            'https://api.telegram.org/bot' . $botToken . '/answerCallbackQuery',
            http_build_query(['callback_query_id' => $callbackId, 'text' => $text])
        );
    }

    /**
     * Заменить текст сообщения. $replyMarkup=null → кнопки убираются; иначе задаёт новые.
     * Как и sendMessage — до 3 попыток: доступ к api.telegram.org с сервера бывает
     * нестабилен (таймауты), а без ретрая правка сообщения молча не применяется.
     */
    public static function editMessageText(string $botToken, string $chatId, int $messageId, string $text, ?string $parseMode = null, ?string $replyMarkup = null): bool
    {
        if ($botToken === '' || $chatId === '') { return false; }
        $params = [
            'chat_id'                  => $chatId,
            'message_id'               => $messageId,
            'text'                     => $text,
            'disable_web_page_preview' => '1',
        ];
        if ($parseMode !== null)   { $params['parse_mode']   = $parseMode; }
        if ($replyMarkup !== null) { $params['reply_markup'] = $replyMarkup; }
        $url     = 'https://api.telegram.org/bot' . $botToken . '/editMessageText';
        $payload = http_build_query($params);

        for ($attempt = 1; $attempt <= 3; $attempt++) {
            $raw = self::httpPost($url, $payload);
            if ($raw !== null) {
                $d = json_decode($raw, true);
                if (is_array($d) && !empty($d['ok'])) {
                    // Сообщение переписано — отмечаем в журнале (kind='edit'),
                    // чтобы по chat_id/message_id было видно актуальный текст.
                    TelegramOutbox::record($chatId, $messageId, 'council', 'edit', null, $text);
                    return true;
                }
                error_log('TelegramBot::editMessageText не ок: ' . mb_substr((string) $raw, 0, 200));
                return false;   // ответ есть, но не ок — повтор не поможет
            }
            if ($attempt < 3) { sleep(2); }   // сетевой сбой — пробуем ещё
        }
        return false;
    }

    /**
     * Редактировать текст сообщения.
     * @return bool true если успешно
     */
    public static function editMessage(string $botToken, string $chatId, string $messageId, string $text, ?string $parseMode = null, ?string $replyMarkup = null): bool
    {
        if ($botToken === '' || $chatId === '' || $messageId === '') { return false; }
        $params = [
            'chat_id'                  => $chatId,
            'message_id'               => $messageId,
            'text'                     => $text,
            'disable_web_page_preview' => '1',
        ];
        if ($parseMode !== null)   { $params['parse_mode']   = $parseMode; }
        if ($replyMarkup !== null) { $params['reply_markup'] = $replyMarkup; }
        $url     = 'https://api.telegram.org/bot' . $botToken . '/editMessageText';
        $payload = http_build_query($params);

        for ($attempt = 1; $attempt <= 3; $attempt++) {
            $raw = self::httpPost($url, $payload);
            if ($raw !== null) {
                $d = json_decode($raw, true);
                if (is_array($d) && !empty($d['ok'])) {
                    // Обновляем payload в outbox
                    (new BotOutboxRepository())->record('telegram', $chatId, $messageId, 'edit', ['text' => $text]);
                    return true;
                }
                error_log('TelegramBot::editMessage не ок: ' . mb_substr((string) $raw, 0, 200));
                return false;
            }
            if ($attempt < 3) { sleep(2); }
        }
        return false;
    }

    /**
     * Удалить сообщение.
     * @return bool true если успешно
     */
    public static function deleteMessage(string $botToken, string $chatId, string $messageId): bool
    {
        if ($botToken === '' || $chatId === '' || $messageId === '') { return false; }
        $url = 'https://api.telegram.org/bot' . $botToken . '/deleteMessage';
        $payload = http_build_query([
            'chat_id'    => $chatId,
            'message_id' => $messageId,
        ]);

        for ($attempt = 1; $attempt <= 3; $attempt++) {
            $raw = self::httpPost($url, $payload);
            if ($raw !== null) {
                $d = json_decode($raw, true);
                if (is_array($d) && !empty($d['ok'])) {
                    return true;
                }
                error_log('TelegramBot::deleteMessage не ок: ' . mb_substr((string) $raw, 0, 200));
                return false;
            }
            if ($attempt < 3) { sleep(2); }
        }
        return false;
    }

    private static function httpPost(string $url, string $body): ?string
    {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_POSTFIELDS     => $body,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT        => 15,
            ]);
            $res = curl_exec($ch);
            $err = curl_error($ch);
            curl_close($ch);
            if ($res === false) { error_log('TelegramBot: curl ошибка: ' . $err); return null; }
            return (string) $res;
        }

        $ctx = stream_context_create(['http' => [
            'method'        => 'POST',
            'header'        => 'Content-Type: application/x-www-form-urlencoded',
            'content'       => $body,
            'timeout'       => 15,
            'ignore_errors' => true,
        ]]);
        $res = @file_get_contents($url, false, $ctx);
        return $res === false ? null : (string) $res;
    }
}
