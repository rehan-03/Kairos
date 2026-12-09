import { db } from '@/lib/db';
import { reminderFigures } from '@/lib/reminder-facts';
import { normalizeWhatsAppPhone } from '@/lib/whatsapp';
import { getWhatsAppCloudConfig, renderWhatsAppTemplate, submitWhatsAppTemplate, type WhatsAppStatusEvent } from '@/lib/whatsapp-cloud';
import { getCustomerById } from '@/modules/customers';
import type { WhatsAppDeliveryStatus } from '@prisma/client';
import { fail, isOpen, loadInvoice, loadReminder, loadSettings, outstandingOf } from './service';

async function prepare(reminderId: string, userId: string) {
  const config = getWhatsAppCloudConfig();
  if (!config || config.ownerId !== userId) fail(503, 'WhatsApp Business is unavailable on this workspace.');
  const reminder = await loadReminder(reminderId);
  if (reminder.status !== 'draft' || reminder.whatsappDeliveryStatus) fail(409, 'This reminder has already been submitted.');
  const [invoice, settings] = await Promise.all([loadInvoice(reminder.invoiceId), loadSettings()]);
  if (settings.demoSafeWhatsApp) fail(409, 'Demo-safe mode is on.');
  if (!isOpen(invoice)) fail(409, 'Only an open invoice can receive a reminder.');
  const customer = await getCustomerById(invoice.customerId);
  const phone = normalizeWhatsAppPhone(customer?.phone);
  if (!phone || customer?.archivedAt) fail(409, 'An active customer with a valid WhatsApp number is required.');
  const figures = reminderFigures(outstandingOf(invoice), invoice.dueDate, settings.upiId);
  if (!figures.upiId || /[\n\r\t]/.test(figures.upiId)) fail(409, 'Enter a valid UPI ID in Settings.');
  const body = renderWhatsAppTemplate(figures);
  return { config, reminder, phone, body, figures };
}

export async function previewWhatsAppReminder(reminderId: string, userId: string) {
  const { phone, body } = await prepare(reminderId, userId);
  return { phone, body };
}

export async function sendWhatsAppReminder(reminderId: string, userId: string, input: Record<string, unknown>) {
  if (input.permissionConfirmed !== true) fail(400, 'Confirm the customer agreed to WhatsApp payment reminders.');
  const { config, reminder, phone, body, figures } = await prepare(reminderId, userId);
  if (input.phone !== phone || input.body !== body) fail(409, 'The number or invoice details changed. Review the message again.');

  const claim = await db.reminder.updateMany({
    where: { id: reminderId, status: 'draft', whatsappDeliveryStatus: null },
    data: { channel: 'whatsapp', whatsappDeliveryStatus: 'pending', whatsappMessageBody: body },
  });
  if (!claim.count) fail(409, 'This reminder has already been submitted.');

  const result = await submitWhatsAppTemplate(config, reminderId, phone, figures);
  await db.reminder.updateMany({
    where: { id: reminderId, whatsappDeliveryStatus: 'pending' },
    data: {
      whatsappDeliveryStatus: result.status,
      ...(result.status === 'accepted' ? { whatsappMessageId: result.messageId } : {}),
    },
  });
  return loadReminder(reminder.id);
}

const PRIOR_STATES: Record<WhatsAppStatusEvent['status'], WhatsAppDeliveryStatus[]> = {
  sent: ['pending', 'unknown', 'accepted'],
  delivered: ['pending', 'unknown', 'accepted', 'sent', 'failed'],
  read: ['pending', 'unknown', 'accepted', 'sent', 'failed', 'delivered'],
  failed: ['pending', 'unknown', 'accepted', 'sent'],
};

export async function applyWhatsAppStatus(event: WhatsAppStatusEvent) {
  await db.$transaction(async (tx) => {
    const changes = await tx.reminder.updateManyAndReturn({
      where: {
        whatsappDeliveryStatus: { in: PRIOR_STATES[event.status] },
        OR: [
          { whatsappMessageId: event.id },
          ...(event.reminderId ? [{ id: event.reminderId, whatsappMessageId: null }] : []),
        ],
      },
      data: { whatsappDeliveryStatus: event.status, whatsappMessageId: event.id },
      select: { id: true, invoiceId: true, sentAt: true },
    });
    if (event.status === 'failed') return;
    for (const reminder of changes) {
      if (reminder.sentAt) continue;
      const sentAt = new Date();
      await tx.reminder.update({ where: { id: reminder.id }, data: { status: 'sent', sentAt } });
      await tx.invoice.updateMany({
        where: { id: reminder.invoiceId, OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: sentAt } }] },
        data: { lastReminderAt: sentAt },
      });
    }
  });
}
