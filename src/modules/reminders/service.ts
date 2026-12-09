import { createGroqChatCompletion, getGroqApiKey } from '@/lib/ai';
import { getInvoiceById, InvoiceServiceError } from '@/modules/invoices';
import { getSettings } from '@/modules/settings';
import { getCustomerById } from '@/modules/customers';
import { reminderFigures, hasReminderFigures, type ReminderFigures as Figures } from '@/lib/reminder-facts';
import { buildWhatsAppLink } from '@/lib/whatsapp';
import * as repository from './repository';
import type {
  CreateReminderInput,
  UpdateReminderInput,
  SendReminderInput,
  ReminderTone,
  ReminderLanguage,
  ReminderChannel,
} from './types';

/*
 * Reminders service. Owns the `reminders` table only (via ./repository).
 * Invoice, settings and customer data are read through their modules' public indexes.
 * Errors are thrown as Error objects carrying a numeric `status`; routes map them with isReminderError.
 * Single demo account, so reminders are not scoped per user.
 */

const TONES: readonly ReminderTone[] = ['friendly', 'firm', 'final'];
const MAX_MESSAGE_LENGTH = 1000;
const AI_TIMEOUT_MS = 6000;
const AI_MODEL = 'qwen/qwen3.8-27b';

const MSG_TONE = 'Choose a tone: friendly, firm or final.';
const MSG_EMPTY = 'Please write a message before sending.';
const MSG_TOO_LONG = 'Your message is too long. Please keep it under 1000 characters.';
const MSG_FIGURES = 'Your message must include the amount, due date and UPI ID. Please add them back before sending.';

type InvoiceFacts = {
  status: string;
  amount: unknown;
  outstandingAmount?: unknown;
  dueDate: string | Date;
  customerId: string;
  archivedAt?: unknown;
};

export function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

export function isReminderError(err: unknown): err is { status: number; message: string } {
  return err instanceof Error && typeof (err as { status?: unknown }).status === 'number';
}

function toNumber(value: unknown): number {
  const n = Number(String(value));
  return Number.isFinite(n) ? n : 0;
}

export function outstandingOf(invoice: InvoiceFacts): number {
  return toNumber(invoice.outstandingAmount ?? invoice.amount);
}

export function isOpen(invoice: InvoiceFacts): boolean {
  return ['sent', 'overdue', 'partial'].includes(invoice.status) && !invoice.archivedAt && outstandingOf(invoice) > 0;
}

function figuresFor(invoice: InvoiceFacts, upiId: string): Figures {
  return reminderFigures(outstandingOf(invoice), invoice.dueDate, upiId);
}

// Re-inserts only the stored figures that the owner's edit removed.
function withFigures(body: string, f: Figures): string {
  const parts: string[] = [];
  if (!body.includes(f.amountText)) parts.push(`Amount due: ${f.amountText}`);
  if (!body.includes(f.dueDateText)) parts.push(`Due date: ${f.dueDateText}`);
  if (!body.includes(f.upiId)) parts.push(`UPI ID: ${f.upiId}`);
  if (parts.length === 0) return body;
  return `${body.trimEnd()}\n\n${parts.join('\n')}`;
}

const TEMPLATES: Record<ReminderLanguage, Record<ReminderTone, (f: Figures) => string>> = {
  english: {
    friendly: (f) =>
      `Hello, this is a friendly reminder that ${f.amountText} is due on ${f.dueDateText}. You can pay by UPI to ${f.upiId}. Thank you!`,
    firm: (f) =>
      `Hello, the payment of ${f.amountText} was due on ${f.dueDateText} and is still pending. Please pay to UPI ID ${f.upiId} as soon as possible.`,
    final: (f) =>
      `Hello, this is a final reminder. ${f.amountText} has been overdue since ${f.dueDateText}. Please pay to UPI ID ${f.upiId} today to avoid further action.`,
  },
  hinglish: {
    friendly: (f) =>
      `Namaste, ek chhota sa reminder: ${f.amountText} ki payment ${f.dueDateText} ko due hai. Aap UPI ID ${f.upiId} par pay kar sakte hain. Dhanyavaad!`,
    firm: (f) =>
      `Namaste, ${f.amountText} ki payment ${f.dueDateText} ko due thi aur abhi tak pending hai. Kripya jald se jald UPI ID ${f.upiId} par payment kar dein.`,
    final: (f) =>
      `Namaste, yeh final reminder hai. ${f.amountText} ${f.dueDateText} se overdue hai. Kripya aaj hi UPI ID ${f.upiId} par payment karein, warna aage action lena padega.`,
  },
};

function parseTone(value: unknown): ReminderTone {
  if (typeof value === 'string' && (TONES as readonly string[]).includes(value)) {
    return value as ReminderTone;
  }
  return fail(400, MSG_TONE);
}

function parseLanguage(value: unknown): ReminderLanguage {
  return value === 'hinglish' ? 'hinglish' : 'english';
}

function parseChannel(value: unknown): ReminderChannel {
  return value === 'clipboard' ? 'clipboard' : 'whatsapp';
}

const reminderDraftCache = new Map<string, { text: string; timestamp: number }>();
const REMINDER_DRAFT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function draftWithAi(
  tone: ReminderTone,
  language: ReminderLanguage,
  f: Figures,
): Promise<string | null> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    console.warn('Groq API key is not configured; using the reminder template.');
    return null;
  }

  const cacheKey = `${tone}:${language}:${f.amountText}:${f.dueDateText}:${f.upiId}`;
  const cached = reminderDraftCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < REMINDER_DRAFT_CACHE_TTL_MS) {
    return cached.text;
  }

  try {
    const text = await createGroqChatCompletion({
      model: AI_MODEL,
      maxTokens: 500,
      systemPrompt:
        'You write short payment reminders for a small service business to send on WhatsApp. ' +
        'Write only the message text, with no preamble. Keep the requested tone and language.',
      userPrompt:
        `Tone: ${tone}. Language: ${language}.\n` +
        `Include exactly these figures, unchanged: amount ${f.amountText}, due date ${f.dueDateText}, UPI ID ${f.upiId}.\n` +
        `Keep it under 600 characters.`,
      timeoutMs: AI_TIMEOUT_MS,
    });

    if (!text || text.length > MAX_MESSAGE_LENGTH || !hasReminderFigures(text, f)) return null;

    reminderDraftCache.set(cacheKey, { text, timestamp: Date.now() });
    return text;
  } catch (err) {
    console.warn('Groq reminder draft failed; using the template.', err);
    return null;
  }
}

async function buildDraft(
  tone: ReminderTone,
  language: ReminderLanguage,
  invoice: InvoiceFacts,
  upiId: string,
): Promise<{ body: string; source: 'ai' | 'template' }> {
  const figures = figuresFor(invoice, upiId);
  const aiText = await draftWithAi(tone, language, figures);
  if (aiText) return { body: aiText, source: 'ai' };
  const template = TEMPLATES[language][tone](figures);
  return { body: withFigures(template, figures), source: 'template' };
}

export async function loadInvoice(invoiceId: string) {
  try {
    return await getInvoiceById(invoiceId);
  } catch (error) {
    if (error instanceof InvoiceServiceError && /not found/i.test(error.message)) fail(404, 'Invoice not found.');
    throw error;
  }
}

export async function loadSettings() {
  const rows = await getSettings();
  const settings = rows[0];
  if (!settings) fail(409, 'Settings are not configured yet.');
  return settings;
}

export async function loadReminder(reminderId: string) {
  const reminder = await repository.findReminderById(reminderId);
  if (!reminder) fail(404, 'Reminder not found');
  return reminder;
}

// Editing: trims, rejects empty or too-long text, and re-inserts stored figures if removed.
function normaliseEditedBody(raw: unknown, f: Figures): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) fail(400, MSG_EMPTY);
  if (text.length > MAX_MESSAGE_LENGTH) fail(400, MSG_TOO_LONG);
  const withFig = withFigures(text, f);
  if (withFig.length > MAX_MESSAGE_LENGTH) fail(400, MSG_TOO_LONG);
  return withFig;
}

// Sending: strict check, the text must already contain the stored figures.
function validateSendBody(raw: string, f: Figures): string {
  const text = raw.trim();
  if (!text) fail(400, MSG_EMPTY);
  if (text.length > MAX_MESSAGE_LENGTH) fail(400, MSG_TOO_LONG);
  if (!hasReminderFigures(text, f)) fail(400, MSG_FIGURES);
  return text;
}

export async function listReminders(filter: { invoiceId?: string } = {}) {
  return repository.findReminders(filter);
}

export async function getReminderById(reminderId: string) {
  return loadReminder(reminderId);
}

export async function createReminder(invoiceId: string, input: CreateReminderInput) {
  const tone = parseTone(input?.tone);
  const invoice = await loadInvoice(invoiceId);
  if (!isOpen(invoice)) {
    fail(409, 'Only an open invoice can receive a reminder.');
  }
  const settings = await loadSettings();
  const language = parseLanguage(input?.language ?? settings.reminderLanguage);
  const { body, source } = await buildDraft(tone, language, invoice, settings.upiId);

  return repository.insertReminder({
    invoiceId,
    tone,
    language,
    draftSource: source,
    channel: null,
    messageBody: body,
    status: 'draft',
  });
}

export async function updateReminder(reminderId: string, input: UpdateReminderInput) {
  const existing = await loadReminder(reminderId);
  if (existing.status !== 'draft' || existing.whatsappDeliveryStatus) {
    fail(409, 'Only draft reminders can be edited.');
  }
  const invoice = await loadInvoice(existing.invoiceId);
  if (!isOpen(invoice)) {
    fail(409, 'This invoice is already paid or archived, so the draft cannot be edited.');
  }
  const settings = await loadSettings();
  const figures = figuresFor(invoice, settings.upiId);
  const messageBody = normaliseEditedBody(input?.messageBody, figures);

  const updated = await repository.updateUnsentReminder(reminderId, { messageBody });
  if (!updated) fail(409, 'This reminder has already been submitted.');
  return updated;
}

export async function deleteReminder(reminderId: string) {
  const existing = await loadReminder(reminderId);
  if (existing.status !== 'draft' || existing.whatsappDeliveryStatus) {
    fail(409, 'Sent reminders are kept as a record and cannot be deleted.');
  }
  await repository.deleteReminderById(reminderId);
}

export async function sendReminder(reminderId: string, input: SendReminderInput = {}) {
  const reminder = await loadReminder(reminderId);
  if (reminder.whatsappDeliveryStatus) fail(409, 'This reminder is tracked by WhatsApp.');
  const invoice = await loadInvoice(reminder.invoiceId);
  if (!isOpen(invoice)) fail(409, 'Only an open invoice can receive a reminder.');
  const settings = await loadSettings();
  const figures = figuresFor(invoice, settings.upiId);
  const messageBody = validateSendBody(reminder.messageBody, figures);
  const channel = parseChannel(input?.channel);
  const sentAt = new Date();

  const sent = reminder.status === 'sent' ? reminder : await repository.confirmManualSend(reminderId, reminder.invoiceId, sentAt, channel, reminder.messageBody);
  if (!sent) fail(409, 'The reminder changed. Reload it before confirming.');
  const customer = settings.demoSafeWhatsApp ? null : await getCustomerById(invoice.customerId);
  const whatsappUrl = buildWhatsAppLink(messageBody, customer?.phone);
  return { reminder: sent, whatsappUrl };
}
