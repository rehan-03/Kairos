'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Clipboard, MessageCircle, RotateCw } from 'lucide-react';
import ReminderDraftEditor from '@/components/ReminderDraftEditor';
import {
  createInvoiceReminder, createReminderSend, getCustomers, getInvoices, getSettings,
  getWhatsAppReminderPreview, listInvoiceReminders, sendWhatsAppReminder,
  type WhatsAppReminderPreview,
} from '@/lib/api';
import { hasReminderFigures, reminderFigures } from '@/lib/reminder-facts';
import { buildWhatsAppLink, normalizeWhatsAppPhone } from '@/lib/whatsapp';
import type { Reminder, ReminderLanguage, ReminderTone } from '@/types/reminder';

type Invoice = Awaited<ReturnType<typeof getInvoices>>[number];
type Customer = Awaited<ReturnType<typeof getCustomers>>[number];
type Settings = Awaited<ReturnType<typeof getSettings>>[number];
const OPEN = new Set(['sent', 'partial', 'overdue']);
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50';
const primary = `${button} border-transparent bg-foreground text-background hover:bg-foreground/85`;
const field = 'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

const statusLabels: Record<NonNullable<Reminder['whatsappDeliveryStatus']>, string> = {
  pending: 'Submitting to WhatsApp', accepted: 'Accepted by WhatsApp', sent: 'Sent by WhatsApp',
  delivered: 'Delivered', read: 'Read', failed: 'Delivery failed', unknown: 'Delivery unconfirmed',
};

function labelFor(reminder: Reminder) {
  if (reminder.whatsappDeliveryStatus) return statusLabels[reminder.whatsappDeliveryStatus];
  return reminder.status === 'sent' ? 'Manually confirmed' : 'Draft';
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export default function ReminderComposer({ initialInvoiceId, cloudConfigured }: {
  initialInvoiceId: string;
  cloudConfigured: boolean;
}) {
  const [data, setData] = useState<{ invoices: Invoice[]; customers: Customer[]; settings?: Settings }>();
  const [invoiceId, setInvoiceId] = useState(initialInvoiceId);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([getInvoices(), getCustomers(), getSettings()]).then(([rows, customers, settings]) => {
      if (!active) return;
      const invoices = rows.filter((row) => OPEN.has(row.status) && row.remaining_balance > 0);
      setData({ invoices, customers, settings: settings[0] });
    }).catch((error) => { if (active) setLoadError(message(error)); });
    return () => { active = false; };
  }, [retry]);

  const invoice = data?.invoices.find((row) => row.id === invoiceId);
  const settings = data?.settings;
  const customer = data?.customers.find((row) => row.id === invoice?.customerId);
  const demo = settings?.demoSafeWhatsApp ?? true;
  const selectedPhone = demo ? null : normalizeWhatsAppPhone(customer?.phone);

  return (
    <section aria-labelledby="reminder-title" className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Collections
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h1 id="reminder-title" className="text-2xl font-semibold tracking-tight">Payment reminders</h1>
          <span className="text-xs text-muted-foreground">{demo ? 'Demo-safe mode' : cloudConfigured ? 'WhatsApp Business configured' : 'Manual WhatsApp sending'}</span>
        </div>
      </header>

      {loadError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm">
        <span>{loadError}</span><button className={button} onClick={() => { setLoadError(''); setRetry(retry + 1); }}>Retry</button>
      </div>}
      {!data && !loadError && <p role="status" className="text-sm text-muted-foreground">Loading open invoices…</p>}
      {data && <section className="rounded-lg border border-border bg-card p-4 sm:p-5">
        {data.invoices.length ? <label className="block text-sm font-medium">
          Open invoice
          <select className={field} value={invoice?.id ?? ''} onChange={(event) => setInvoiceId(event.target.value)}>
            <option value="">Choose an invoice</option>
            {data.invoices.map((row) => <option key={row.id} value={row.id}>
              {row.customer_name} · {reminderFigures(row.remaining_balance, row.due_date, '').amountText} · {row.due_date.slice(0, 10)}
            </option>)}
          </select>
        </label> : <p className="text-sm text-muted-foreground">There are no open invoices to follow up on.</p>}
        {invoiceId && !invoice && <p className="mt-2 text-sm text-muted-foreground">This invoice is no longer open. Choose another invoice to continue.</p>}
      </section>}
      {invoice && !settings?.upiId.trim() && <p role="status" className="text-sm">
        <Link className="underline underline-offset-4" href="/settings">Add a UPI ID in Settings</Link> to draft payment reminders.
      </p>}
      {invoice && settings?.upiId.trim() && <InvoiceReminder key={invoice.id} invoice={invoice} settings={settings}
        phone={selectedPhone} cloudEnabled={cloudConfigured && !demo} />}
    </section>
  );
}

function InvoiceReminder({ invoice, settings, phone, cloudEnabled }: {
  invoice: Invoice;
  settings: Settings;
  phone: string | null;
  cloudEnabled: boolean;
}) {
  const [history, setHistory] = useState<Reminder[]>([]);
  const [reminderId, setReminderId] = useState<string | null>(null);
  const [tone, setTone] = useState<ReminderTone>('friendly');
  const [language, setLanguage] = useState<ReminderLanguage>(settings.reminderLanguage ?? 'english');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [manualReady, setManualReady] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [preview, setPreview] = useState<WhatsAppReminderPreview>();
  const [permission, setPermission] = useState(false);
  const facts = reminderFigures(invoice.remaining_balance, invoice.due_date, settings.upiId);
  const reminder = history.find((item) => item.id === reminderId);
  const editable = reminder?.status === 'draft' && !reminder.whatsappDeliveryStatus;
  const outstandingSend = history.some((item) => ['pending', 'accepted', 'unknown'].includes(item.whatsappDeliveryStatus ?? ''));

  useEffect(() => {
    let active = true;
    listInvoiceReminders(invoice.id).then((rows) => {
      if (active) setHistory(rows);
    }).catch((err) => { if (active) setError(message(err)); });
    return () => { active = false; };
  }, [invoice.id]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }

  function select(item: Reminder) {
    setReminderId(item.id);
    setManualReady(false);
    setCopyFailed(false);
    setPreview(undefined);
    setPermission(false);
    setError('');
    setNotice('');
  }

  function store(item: Reminder) {
    setHistory((rows) => rows.some((row) => row.id === item.id)
      ? rows.map((row) => row.id === item.id ? item : row) : [item, ...rows]);
  }

  async function generate() {
    const draft = await createInvoiceReminder(invoice.id, { tone, language });
    store(draft);
    select(draft);
  }

  async function copy(body: string) {
    try {
      await navigator.clipboard.writeText(body);
      setNotice('Message copied.');
      if (editable) setManualReady(true);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.47fr)]">
      <section className="min-w-0 space-y-5 rounded-lg border border-border bg-card p-4 sm:p-5" aria-label="Reminder composer">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-border pb-4 sm:grid-cols-[1fr_1fr_1.4fr]">
          <div><dt className="text-xs text-muted-foreground">Balance due</dt><dd className="font-mono text-xl font-semibold tabular-nums">{facts.amountText}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Due date</dt><dd className="mt-1 text-sm">{facts.dueDateText}</dd></div>
          <div className="col-span-2 sm:col-span-1"><dt className="text-xs text-muted-foreground">UPI ID</dt><dd className="mt-1 break-words text-sm">{facts.upiId}</dd></div>
        </dl>
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-sm font-medium">Tone
            <select className={field} value={tone} onChange={(e) => setTone(e.target.value as ReminderTone)}>
              <option value="friendly">Friendly</option><option value="firm">Firm</option><option value="final">Final</option>
            </select>
          </label>
          <label className="text-sm font-medium">Language
            <select className={field} value={language} onChange={(e) => setLanguage(e.target.value as ReminderLanguage)}>
              <option value="english">English</option><option value="hinglish">Hinglish</option>
            </select>
          </label>
          <button className={`${primary} col-span-2 sm:col-span-1`} disabled={busy || dirty} onClick={() => void run(generate)}>Generate draft</button>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {reminder && <>
          {editable ? <ReminderDraftEditor key={reminder.id} reminderId={reminder.id} initialBody={reminder.messageBody}
            amount={facts.amountText} dueDate={facts.dueDateText} upiId={facts.upiId}
            onDirty={setDirty} onSaved={(body) => { store({ ...reminder, messageBody: body }); setManualReady(false); }} />
            : <div className="space-y-2"><p className="text-sm font-medium">{labelFor(reminder)}</p>
              <p className="whitespace-pre-wrap rounded-md border border-border bg-background p-3 text-sm">{reminder.whatsappMessageBody ?? reminder.messageBody}</p>
            </div>}
          {editable && <div className="space-y-3 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">{settings.demoSafeWhatsApp ? 'The demo opens WhatsApp without a recipient.' : phone ? `Recipient +${phone}` : 'No valid WhatsApp number on this customer.'}</p>
            {dirty && <p className="text-sm">Save or discard your changes to continue.</p>}
            {!hasReminderFigures(reminder.messageBody, facts) && <p className="text-sm text-destructive">The invoice details changed. Generate a fresh draft before sharing.</p>}
            <div className="flex flex-wrap gap-2">
              {!dirty && !busy && hasReminderFigures(reminder.messageBody, facts) && (settings.demoSafeWhatsApp || phone) &&
                <a className={button} href={buildWhatsAppLink(reminder.messageBody, phone)} target="_blank" rel="noopener noreferrer"
                  onClick={() => { setManualReady(true); setNotice('Send the message in WhatsApp, then confirm here.'); }}>
                  <MessageCircle className="size-4" aria-hidden="true" /> Open in WhatsApp
                </a>}
              <button className={button} disabled={dirty || busy || !hasReminderFigures(reminder.messageBody, facts)} onClick={() => void copy(reminder.messageBody)}>
                <Clipboard className="size-4" aria-hidden="true" /> Copy message
              </button>
              {manualReady && <button className={button} disabled={dirty || busy} onClick={() => void run(async () => {
                const result = await createReminderSend(reminder.id, { channel: 'whatsapp' });
                store(result.reminder);
                setNotice('Reminder confirmed. Collections history updated.');
              })}>Mark as sent</button>}
            </div>
            {copyFailed && <label className="block text-sm">Select and copy this message
              <textarea className="mt-1 w-full rounded-md border border-input p-2" readOnly value={reminder.messageBody} rows={4}
                onFocus={(e) => { e.currentTarget.select(); setManualReady(true); }} />
            </label>}
            {cloudEnabled && !outstandingSend && <button className={button} disabled={busy || dirty || !!preview} onClick={() => void run(async () => {
              setPreview(await getWhatsAppReminderPreview(reminder.id));
              setPermission(false);
            })}>Review WhatsApp Business message</button>}
            {outstandingSend && <p className="text-sm text-muted-foreground">A previous WhatsApp Business send is awaiting confirmation. Check reminder history before sending again.</p>}
            {preview && <div className="space-y-3 rounded-lg border border-border bg-background p-4">
              <h2 className="text-sm font-semibold">Approved template preview</h2>
              <p className="text-xs text-muted-foreground">To +{preview.phone}</p>
              <p className="text-sm">{preview.body}</p>
              <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={permission}
                onChange={(e) => setPermission(e.target.checked)} /> The customer agreed to receive payment reminders on WhatsApp.</label>
              <button className={primary} disabled={!permission || busy || dirty} onClick={() => void run(async () => {
                const sent = await sendWhatsAppReminder(reminder.id, { ...preview, permissionConfirmed: permission });
                store(sent);
                setPreview(undefined);
              })}>Send with WhatsApp Business</button>
              <button className={`${button} ml-2`} disabled={busy} onClick={() => setPreview(undefined)}>Cancel</button>
            </div>}
          </div>}
        </>}
      </section>
      <aside className="rounded-lg border border-border bg-card" aria-label="Reminder history">
        <div className="flex items-center justify-between gap-2 p-4">
          <h2 className="text-sm font-semibold">Reminder history</h2>
          <button type="button" className="rounded p-2 hover:bg-muted disabled:opacity-50" aria-label="Refresh reminder status" disabled={busy || dirty}
            onClick={() => void run(async () => setHistory(await listInvoiceReminders(invoice.id)))}><RotateCw className="size-4" aria-hidden="true" /></button>
        </div>
        {history.length ? <ul className="divide-y divide-border border-t border-border">
          {history.map((row) => <li key={row.id}>
            <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-muted aria-pressed:bg-muted"
              aria-pressed={row.id === reminderId} disabled={busy || dirty} onClick={() => select(row)}>
              <span>{labelFor(row)}</span><span className="text-xs tabular-nums text-muted-foreground">{dateTime.format(new Date(row.sentAt ?? row.createdAt))}</span>
            </button>
          </li>)}
        </ul> : <p className="px-4 pb-4 text-sm text-muted-foreground">No reminders for this invoice yet.</p>}
      </aside>
    </div>
  );
}
