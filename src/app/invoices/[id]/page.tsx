'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import PageHeader from '@/components/PageHeader';
import ErrorCard from '@/components/ErrorCard';
import InvoiceAmountSummary from '@/components/InvoiceAmountSummary';
import PaymentsList from '@/components/PaymentsList';
import InvoiceActionBar from '@/components/InvoiceActionBar';
import { buildWhatsAppLink } from '@/lib/whatsapp';
import { reminderFigures } from '@/lib/reminder-facts';
import {
  ApiError,
  getCustomerById,
  getInvoiceById,
  getSettings,
} from '@/lib/api';
import type { Invoice } from '@/types/invoice';
import type { Payment } from '@/types/payment';
import { ArrowLeft, Loader2 } from 'lucide-react';

type InvoiceDetail = {
  invoice: Invoice;
  customer_name: string;
  paid_amount: number;
  remaining_balance: number;
  payments: Payment[];
};

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: invoiceId } = use(params);
  const [detail, setDetail] = useState<InvoiceDetail | null>(null);
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setErrorStatus(null);
    try {
      const rawData: any = await getInvoiceById(invoiceId);
      const invoiceData = rawData?.invoice ?? rawData;
      const customerId = invoiceData?.customerId ?? rawData?.customerId;

      const [customerRes, settings] = await Promise.all([
        customerId ? getCustomerById(customerId).catch(() => null) : null,
        getSettings().catch(() => []),
      ]);

      const cust: any = customerRes;
      const customerName =
        cust?.name ??
        cust?.customer?.name ??
        rawData?.customer_name ??
        rawData?.customerName ??
        'Customer';
      const customerPhone = cust?.phone ?? cust?.customer?.phone ?? '';

      const totalAmount = Number(invoiceData?.amount) || 0;
      const outstanding =
        invoiceData?.outstandingAmount !== undefined
          ? Number(invoiceData.outstandingAmount)
          : rawData?.remaining_balance !== undefined
          ? Number(rawData.remaining_balance)
          : totalAmount;
      const paid =
        rawData?.paid_amount !== undefined
          ? Number(rawData.paid_amount)
          : Math.max(0, totalAmount - outstanding);
      const payments = Array.isArray(rawData?.payments) ? rawData.payments : [];

      setDetail({
        invoice: invoiceData,
        customer_name: customerName,
        paid_amount: paid,
        remaining_balance: outstanding,
        payments,
      });
      setPhone(settings[0]?.demoSafeWhatsApp === false ? customerPhone : '');
      setUpiId(settings[0]?.upiId ?? '');
      setError(null);
    } catch (e) {
      if (e instanceof ApiError) {
        setErrorStatus(e.status);
        setError(e.message);
      } else {
        setError(e instanceof Error ? e.message : 'Could not load this invoice.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (isLoading && !detail) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-center text-sm text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
        <p className="font-medium">Loading invoice…</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto w-full max-w-4xl p-6 space-y-4">
        <Link
          href="/invoices"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Invoices</span>
        </Link>
        <ErrorCard
          status={errorStatus}
          message={error ?? 'The requested invoice could not be loaded.'}
          onRetry={load}
        />
      </div>
    );
  }

  const { invoice } = detail;
  const isPaid = detail.remaining_balance <= 0;
  const rawDate = invoice.dueDate || (invoice as any).due_date;
  const dueText = rawDate ? new Date(rawDate).toLocaleDateString('en-IN') : '—';
  const figures = rawDate ? reminderFigures(detail.remaining_balance, rawDate, upiId) : null;
  const message = figures ? `Invoice for ${detail.customer_name}: ${figures.amountText} due ${figures.dueDateText}. Pay by UPI to ${figures.upiId}.` : '';

  const headerAction = (
    <Link
      href="/invoices"
      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground shadow-xs hover:bg-muted transition-colors"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>All invoices</span>
    </Link>
  );

  return (
    <div data-nexen-component="nx_app_invoices__id__page" className="w-full">
      <PageHeader
        title={`Invoice for ${detail.customer_name}`}
        subtitle={`Status: ${invoice.status} · Due ${dueText}`}
        action={headerAction}
      />

      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 space-y-6">
        {invoice.description && (
          <div className="rounded-lg border border-border/80 bg-muted/30 p-3.5 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Note: </span>
            {invoice.description}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <InvoiceAmountSummary
          amount={Number(invoice.amount)}
          paid={detail.paid_amount}
          balance={detail.remaining_balance}
          recordPaymentHref={invoice.status === 'draft' ? undefined : `/payments/new?invoiceId=${invoiceId}`}
        />

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* UPI QR & WhatsApp Dispatch */}
          <div className="flex flex-col items-center justify-center gap-3.5 rounded-xl border border-border bg-card p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-foreground self-start">UPI QR Code</h3>
            {!isPaid && upiId ? <Image
              src={`/api/invoices/${invoiceId}/upi-qr`}
              alt="UPI QR for the outstanding amount"
              className="h-44 w-44 rounded-lg border border-border object-contain p-2 bg-white"
              width={176} height={176} unoptimized
            /> : <p className="text-sm text-muted-foreground">{isPaid ? 'Paid in full.' : 'Add a UPI ID in Settings to generate a QR code.'}</p>}
            {!isPaid && upiId && message && <a href={buildWhatsAppLink(message, phone)} target="_blank" rel="noopener noreferrer"
              className="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted">Open invoice in WhatsApp</a>}
            {!isPaid && invoice.status !== 'draft' && <Link href={`/reminder-draft?invoice=${invoiceId}`}
              className="text-sm text-primary underline-offset-4 hover:underline">Draft payment reminder</Link>}
          </div>

          {/* Payment History */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-foreground mb-3">Recorded Payments</h3>
            <PaymentsList payments={detail.payments} />
          </div>
        </div>

        <InvoiceActionBar
          invoiceId={invoiceId}
          status={invoice.status as any}
          outstandingAmount={detail.remaining_balance}
          onSent={load}
        />
      </div>
    </div>
  );
}
