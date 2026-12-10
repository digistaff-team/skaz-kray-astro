import { Prisma } from '@prisma/client';
import { db } from './db';

/** Хранение message_id исходящих сообщений ботов для последующего редактирования/удаления. */
export interface BotOutboxRecord {
  id: bigint;
  platform: 'telegram' | 'max';
  chatId: string;
  messageId: string;
  type: string;
  payload: Record<string, unknown> | null;
  sentAt: Date;
}

export interface BotOutboxCreateInput {
  platform: 'telegram' | 'max';
  chatId: string;
  messageId: string;
  type: string;
  payload?: Record<string, unknown> | null;
}

/** Репозиторий для работы с таблицей bot_outbox. */
export class BotOutboxRepository {
  /** Записать отправленное сообщение. */
  async record(input: BotOutboxCreateInput): Promise<void> {
    await db.botOutbox.create({
      data: {
        platform: input.platform,
        chatId: input.chatId,
        messageId: input.messageId,
        type: input.type,
        // Prisma: JSON-поле не принимает null напрямую — нужен JsonNull;
        // Record<string, unknown> не совпадает с InputJsonValue, приводим явно.
        payload: input.payload
          ? (input.payload as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
    });
  }

  /**
   * Найти сообщения по типу и (опционально) дате отправки.
   * @param type Тип сообщения (meeting_notify, duty_notify, task_notify, ...)
   * @param dateFrom Дата в формате YYYY-MM-DD (sentAt >= dateFrom)
   */
  async findByType(type: string, dateFrom?: string): Promise<BotOutboxRecord[]> {
    const where: Record<string, unknown> = { type };
    if (dateFrom) {
      where.sentAt = { gte: new Date(dateFrom + 'T00:00:00.000Z') };
    }
    const rows = await db.botOutbox.findMany({
      where,
      orderBy: { sentAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      platform: r.platform as 'telegram' | 'max',
      chatId: r.chatId,
      messageId: r.messageId,
      type: r.type,
      payload: r.payload as Record<string, unknown> | null,
      sentAt: r.sentAt,
    }));
  }
}