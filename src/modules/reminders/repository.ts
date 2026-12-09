import { Prisma, type Reminder, type ReminderStatus } from '@prisma/client';
import { db } from '@/lib/db';

export type ReminderRecord = Reminder;
export type ReminderCreateData = Prisma.ReminderUncheckedCreateInput;
export type ReminderUpdateData = Prisma.ReminderUncheckedUpdateInput;

export interface ReminderListFilter {
  invoiceId?: string;
  status?: ReminderStatus;
}

function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

/**
 * Lists reminders, newest first, optionally narrowed to one invoice or status.
 */
export async function findReminders(
  filter: ReminderListFilter = {},
): Promise<ReminderRecord[]> {
  return db.reminder.findMany({
    where: {
      ...(filter.invoiceId !== undefined ? { invoiceId: filter.invoiceId } : {}),
      ...(filter.status !== undefined ? { status: filter.status } : {}),
    },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Returns the reminder with the given id, or null when no such row exists.
 */
export async function findReminderById(
  reminderId: string,
): Promise<ReminderRecord | null> {
  return db.reminder.findUnique({
    where: { id: reminderId },
  });
}

/**
 * Inserts a new reminder row and returns it.
 */
export async function insertReminder(
  data: ReminderCreateData,
): Promise<ReminderRecord> {
  return db.reminder.create({
    data,
  });
}

/**
 * Updates the reminder with the given id. Returns null when no such row exists.
 */
export async function updateReminderById(
  reminderId: string,
  data: ReminderUpdateData,
): Promise<ReminderRecord | null> {
  try {
    return await db.reminder.update({
      where: { id: reminderId },
      data,
    });
  } catch (error) {
    if (isRecordNotFound(error)) {
      return null;
    }
    throw error;
  }
}

export async function updateUnsentReminder(reminderId: string, data: ReminderUpdateData) {
  try {
    return await db.reminder.update({ where: { id: reminderId, status: 'draft', whatsappDeliveryStatus: null }, data });
  } catch (error) {
    if (isRecordNotFound(error)) return null;
    throw error;
  }
}

export async function confirmManualSend(
  reminderId: string, invoiceId: string, sentAt: Date, channel: ReminderRecord['channel'], messageBody: string,
) {
  return db.$transaction(async (tx) => {
    const result = await tx.reminder.updateMany({
      where: { id: reminderId, status: 'draft', whatsappDeliveryStatus: null, messageBody },
      data: { status: 'sent', sentAt, channel },
    });
    if (!result.count) return tx.reminder.findFirst({ where: { id: reminderId, status: 'sent', whatsappDeliveryStatus: null } });
    await tx.invoice.updateMany({
      where: { id: invoiceId, OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: sentAt } }] },
      data: { lastReminderAt: sentAt },
    });
    return tx.reminder.findUnique({ where: { id: reminderId } });
  });
}

/**
 * Deletes the reminder with the given id. Returns false when no such row exists.
 */
export async function deleteReminderById(reminderId: string): Promise<boolean> {
  try {
    await db.reminder.delete({
      where: { id: reminderId },
    });
    return true;
  } catch (error) {
    if (isRecordNotFound(error)) {
      return false;
    }
    throw error;
  }
}
