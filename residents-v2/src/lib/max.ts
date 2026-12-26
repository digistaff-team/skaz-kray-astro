// Порт residents/src/MaxWebApp.php + MaxSubscription.php в TypeScript.
// Схема подписи initData у MAX совпадает с Telegram (dev.max.ru/docs/webapps/validation),
// отличие только в отсутствии поля signature — поэтому переиспользуем
// verifyInitData с allowSignatureVariant:false (единый канон: исключаем только hash).

import {
  verifyInitData,
  type InitDataUser,
  type GroupMembershipStatus,
} from './telegram';
import { BotOutboxRepository } from './botOutbox';

const BASE = 'https://botapi.max.ru';
const FETCH_TIMEOUT_MS = 10000;

/** Порт MaxWebApp::verify: та же криптография, но без варианта со signature. */
export function verifyMaxInitData(initData: string, botToken: string): InitDataUser | null {
  return verifyInitData(initData, botToken, { allowSignatureVariant: false });
}

/**
 * Членство в группе жителей MAX: GET /chats/{chatId}/members?user_ids=…
 * с заголовком «Authorization: <token>». Возвращает {"members":[…]} — только
 * найденных участников; пусто → не состоит. Fail-closed (как легаси): любой
 * сбой/аномалия ответа → 'error', доступ не выдаётся.
 *
 * ВНИМАНИЕ: контракт members-эндпоинта статически не сверён с dev.max.ru
 * (SPA-документация) — реализовано по совместимому с TamTam образцу,
 * как и в MaxSubscription.php. Проверить вживую после добавления бота
 * в MAX-группу жителей.
 */
export async function maxChatMemberStatus(
  maxUserId: string,
  botToken: string,
  chatId: string,
): Promise<GroupMembershipStatus> {
  if (!maxUserId || !botToken || !chatId) return 'error';
  try {
    const url =
      BASE +
      '/chats/' +
      encodeURIComponent(chatId) +
      '/members?user_ids=' +
      encodeURIComponent(maxUserId);
    const res = await fetch(url, {
      headers: { Authorization: botToken },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return 'error';
    const data = (await res.json()) as { code?: unknown; members?: unknown };
    if (!data || data.code !== undefined || !Array.isArray(data.members)) return 'error';
    for (const m of data.members) {
      if (m && typeof m === 'object' && String((m as { user_id?: unknown }).user_id ?? '') === maxUserId) {
        return 'subscribed';
      }
    }
    return 'not_subscribed';
  } catch {
    return 'error';
  }
}

/**
 * Отправить личное сообщение пользователю MAX — порт MaxBot::sendMessage
 * (используется в рассылке членам совета — council-meeting-notify).
 * Возвращает messageId или null при ошибке.
 * Автоматически записывает сообщение в bot_outbox.
 */
export async function sendMaxMessage(botToken: string, userId: string, text: string): Promise<string | null> {
  if (!botToken || !userId || !text) return null;
  const url =
    BASE + '/messages?user_id=' + encodeURIComponent(userId) + '&disable_link_preview=true';

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: botToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const data = (await res.json().catch(() => null)) as { code?: unknown; message?: { id?: string; message_id?: string } } | null;
      if (data && data.code === undefined && data.message && (data.message.id || data.message.message_id)) {
        const messageId = String(data.message.id ?? data.message.message_id ?? '');
        if (messageId) {
          try {
            const outbox = new BotOutboxRepository();
            await outbox.record({
              platform: 'max',
              chatId: userId,
              messageId,
              type: 'auto',
              payload: { text },
            });
          } catch {
            // игнорируем ошибку outbox
          }
        }
        return messageId;
      }
      // Ответ есть, но с ошибкой — повтор не поможет, бот не поймёт причину.
      console.error(`sendMaxMessage: не доставлено ${userId}: ${JSON.stringify(data ?? res.status).slice(0, 200)}`);
      return null;
    } catch (err) {
      if (attempt === 3) {
        console.error('sendMaxMessage error:', err instanceof Error ? err.message : String(err));
        return null;
      }
      await new Promise((r) => setTimeout(r, 2000)); // пауза между попытками
    }
  }
  return null;
}

/**
 * Отправить сообщение в чат/канал MAX по chat_id — порт MaxBot::sendToChat.
 * Для групп и каналов MAX API принимает chat_id в query, для личных
 * сообщений — user_id (см. sendMaxMessage).
 * Возвращает messageId или null при ошибке.
 */
export async function sendMaxChatMessage(
  botToken: string,
  chatId: string,
  text: string,
): Promise<string | null> {
  if (!botToken || !chatId || !text) return null;
  const url =
    BASE + '/messages?chat_id=' + encodeURIComponent(chatId) + '&disable_link_preview=true';

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: botToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const data = (await res.json().catch(() => null)) as { code?: unknown; message?: { id?: string; message_id?: string } } | null;
      if (data && data.code === undefined && data.message && (data.message.id || data.message.message_id)) {
        const messageId = String(data.message.id ?? data.message.message_id ?? '');
        if (messageId) {
          try {
            const outbox = new BotOutboxRepository();
            await outbox.record({
              platform: 'max',
              chatId,
              messageId,
              type: 'auto',
              payload: { text },
            });
          } catch {
            // игнорируем ошибку outbox
          }
        }
        return messageId;
      }
      console.error(`sendMaxChatMessage: не доставлено ${chatId}: ${JSON.stringify(data ?? res.status).slice(0, 200)}`);
      return null;
    } catch (err) {
      if (attempt === 3) {
        console.error('sendMaxChatMessage error:', err instanceof Error ? err.message : String(err));
        return null;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return null;
}

/**
 * Редактировать сообщение в MAX.
 * Записывает результат в outbox (type='edit').
 */
export async function editMaxMessage(botToken: string, chatId: string, messageId: string, text: string): Promise<boolean> {
  if (!botToken || !chatId || !messageId || !text) return false;
  const url = BASE + '/messages/edit?message_id=' + encodeURIComponent(messageId) + '&chat_id=' + encodeURIComponent(chatId);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: botToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const data = (await res.json().catch(() => null)) as { code?: unknown } | null;
      if (data && data.code === undefined) {
        try {
          const outbox = new BotOutboxRepository();
          await outbox.record({
            platform: 'max',
            chatId,
            messageId,
            type: 'edit',
            payload: { text },
          });
        } catch {
          // игнорируем ошибку outbox
        }
        return true;
      }
      console.error(`editMaxMessage: не ок ${chatId}/${messageId}: ${JSON.stringify(data ?? res.status).slice(0, 200)}`);
      return false;
    } catch (err) {
      if (attempt === 3) {
        console.error('editMaxMessage error:', err instanceof Error ? err.message : String(err));
        return false;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return false;
}

/**
 * Удалить сообщение в MAX.
 */
export async function deleteMaxMessage(botToken: string, chatId: string, messageId: string): Promise<boolean> {
  if (!botToken || !chatId || !messageId) return false;
  const url = BASE + '/messages/delete?message_id=' + encodeURIComponent(messageId) + '&chat_id=' + encodeURIComponent(chatId);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: botToken },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const data = (await res.json().catch(() => null)) as { code?: unknown } | null;
      if (data && data.code === undefined) {
        return true;
      }
      console.error(`deleteMaxMessage: не ок ${chatId}/${messageId}: ${JSON.stringify(data ?? res.status).slice(0, 200)}`);
      return false;
    } catch (err) {
      if (attempt === 3) {
        console.error('deleteMaxMessage error:', err instanceof Error ? err.message : String(err));
        return false;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return false;
}
