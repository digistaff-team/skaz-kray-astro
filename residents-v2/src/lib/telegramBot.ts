/**
 * Минимальный клиент Telegram Bot API — порт residents/src/TelegramBot.php.
 *
 * Нужен для исходящих сообщений раздела Совета: уведомление новому Дежурному
 * председателю (с inline-кнопкой), запросы казначею, ответы на нажатия кнопок.
 *
 * Токен передаётся в каждый вызов и читается вызывающим в момент вызова: на
 * Vercel module-level чтение process.env даёт undefined (модуль инициализируется
 * до подстановки переменных окружения функции).
 */

export type ParseMode = 'HTML' | 'Markdown' | 'MarkdownV2';

export interface SendOptions {
  parseMode?: ParseMode;
  /** Готовая JSON-строка с reply_markup (inline_keyboard). */
  replyMarkup?: string;
  /** true — без звукового уведомления. */
  silent?: boolean;
}

export interface SentMessage {
  messageId: number;
  chatId: string;
}

import { BotOutboxRepository } from './botOutbox';

const API = 'https://api.telegram.org';
const TIMEOUT_MS = 10_000;

/**
 * Как call(), но сохраняет описание ошибки Bot API: массовой рассылке нужно
 * показать админу, почему сообщение не дошло (бот заблокирован, chat not found,
 * «user is deactivated» и т.п.), а не только счётчик неудач.
 */
async function callDetailed(
  token: string,
  method: string,
  params: Record<string, unknown>,
): Promise<{ result: unknown; error: string | null }> {
  if (token === '') return { result: null, error: 'не задан токен бота' };
  try {
    const res = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => null)) as
      | { ok?: boolean; result?: unknown; description?: string; error_code?: number }
      | null;
    if (!res.ok || !json?.ok) {
      const error = `${res.status} ${json?.description ?? 'без описания'}`.trim();
      console.error(`TelegramBot.${method}: ${error}`);
      return { result: null, error };
    }
    return { result: json.result ?? null, error: null };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`TelegramBot.${method} error:`, error);
    return { result: null, error };
  }
}

/** Один POST в Bot API. Возвращает result или null (ошибка логируется). */
async function call(token: string, method: string, params: Record<string, unknown>): Promise<unknown> {
  if (token === '') return null;
  try {
    const res = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => null)) as
      | { ok?: boolean; result?: unknown; description?: string }
      | null;
    if (!res.ok || !json?.ok) {
      console.error(`TelegramBot.${method}: ${res.status} ${json?.description ?? ''}`.trim());
      return null;
    }
    return json.result ?? null;
  } catch (err) {
    console.error(`TelegramBot.${method} error:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export const TelegramBot = {
  /**
   * Отправить сообщение. Возвращает messageId — он нужен, чтобы потом убрать
   * кнопки через editMessageText (как TelegramBot::sendMessage в легаси).
   * Автоматически записывает сообщение в bot_outbox для последующего редактирования/удаления.
   */
  async sendMessage(
    token: string,
    chatId: string,
    text: string,
    opts: SendOptions = {},
  ): Promise<SentMessage | null> {
    if (chatId === '' || text === '') return null;
    const params: Record<string, unknown> = {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    };
    if (opts.parseMode) params.parse_mode = opts.parseMode;
    if (opts.replyMarkup) params.reply_markup = opts.replyMarkup;
    if (opts.silent) params.disable_notification = true;

    const result = (await call(token, 'sendMessage', params)) as
      | { message_id?: number; chat?: { id?: number | string } }
      | null;
    if (!result?.message_id) return null;

    // Автоматически записываем в outbox (тип 'auto' — вызывающий может перезаписать при необходимости)
    try {
      const outbox = new BotOutboxRepository();
      await outbox.record({
        platform: 'telegram',
        chatId,
        messageId: String(result.message_id),
        type: 'auto',
        payload: { text },
      });
    } catch {
      // Ошибка записи в outbox не должна ломать отправку
    }

    return { messageId: result.message_id, chatId: String(result.chat?.id ?? chatId) };
  },

  /**
   * Отправка с диагностикой: в отличие от sendMessage возвращает причину
   * неудачи. Нужна рассылке, где админ должен видеть, почему адресат пропущен
   * («bot was blocked by the user», «chat not found», «user is deactivated»).
   */
  async sendMessageDetailed(
    token: string,
    chatId: string,
    text: string,
    opts: SendOptions = {},
  ): Promise<{ ok: boolean; messageId: number | null; error: string | null }> {
    if (chatId === '') return { ok: false, messageId: null, error: 'пустой chat_id' };
    if (text === '') return { ok: false, messageId: null, error: 'пустой текст' };
    const params: Record<string, unknown> = {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    };
    if (opts.parseMode) params.parse_mode = opts.parseMode;
    if (opts.replyMarkup) params.reply_markup = opts.replyMarkup;
    if (opts.silent) params.disable_notification = true;

    const { result, error } = await callDetailed(token, 'sendMessage', params);
    const sent = result as { message_id?: number } | null;
    if (error || !sent?.message_id) {
      return { ok: false, messageId: null, error: error ?? 'нет message_id в ответе' };
    }
    return { ok: true, messageId: sent.message_id, error: null };
  },

  /**
   * Удалить сообщение, отправленное ботом (или пользователем в личке — Bot API
   * разрешает удалять и входящие в приватном чате в течение 48 часов).
   */
  async deleteMessage(token: string, chatId: string, messageId: number): Promise<boolean> {
    if (chatId === '' || !messageId) return false;
    const { error } = await callDetailed(token, 'deleteMessage', {
      chat_id: chatId,
      message_id: messageId,
    });
    return error === null;
  },

  /**
   * Переписать текст отправленного сообщения без parse_mode и без клавиатуры.
   * Нужно для массовой правки рассылки (например замена ссылки): текст в
   * рассылке уходит как есть, поэтому и при правке разметку не включаем —
   * иначе символы &, < в тексте сломали бы editMessageText.
   */
  async editMessageTextPlain(
    token: string,
    chatId: string,
    messageId: number,
    text: string,
  ): Promise<{ ok: boolean; error: string | null }> {
    if (chatId === '' || !messageId || text === '') {
      return { ok: false, error: 'пустые параметры' };
    }
    const { error } = await callDetailed(token, 'editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      disable_web_page_preview: true,
    });
    return { ok: error === null, error };
  },

  /**
   * Переписать сообщение. replyMarkup не передан — кнопки снимаются (пустая
   * клавиатура), это нужно после нажатия кнопки: повторное нажатие бессмысленно.
   * Записывает результат в outbox (type='edit').
   */
  async editMessageText(
    token: string,
    chatId: string,
    messageId: number,
    text: string,
    parseMode: ParseMode = 'HTML',
    replyMarkup?: string,
  ): Promise<boolean> {
    if (chatId === '' || !messageId) return false;
    const params: Record<string, unknown> = {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: parseMode,
    };
    // Пустая inline-клавиатура снимает прежние кнопки.
    params.reply_markup = replyMarkup ?? { inline_keyboard: [] };
    const ok = (await call(token, 'editMessageText', params)) !== null;
    if (ok) {
      try {
        const outbox = new BotOutboxRepository();
        await outbox.record({
          platform: 'telegram',
          chatId,
          messageId: String(messageId),
          type: 'edit',
          payload: { text },
        });
      } catch {
        // игнорируем ошибку outbox
      }
    }
    return ok;
  },

  /**
   * Ответ на callback_query — обязателен, иначе у клиента крутится часы на кнопке.
   * text показывает toast (не более 200 символов).
   */
  async answerCallbackQuery(token: string, callbackId: string, text?: string): Promise<boolean> {
    if (callbackId === '') return false;
    const params: Record<string, unknown> = { callback_query_id: callbackId };
    if (text) params.text = text.slice(0, 200);
    return (await call(token, 'answerCallbackQuery', params)) !== null;
  },
};
