import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { reminderFigures } from '@/lib/reminder-facts';
import { buildWhatsAppLink } from '@/lib/whatsapp';
import { getCustomerById } from '@/modules/customers';
import { confirmInvoiceSent, getInvoiceById, InvoiceServiceError } from '@/modules/invoices';
import { getWorkspaceSettings } from '@/modules/settings';

export async function POST(request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  if (!await getAuthenticatedUserId(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { invoiceId } = await params;
  try {
    const [invoice, settings] = await Promise.all([getInvoiceById(invoiceId), getWorkspaceSettings()]);
    const customer = settings.demoSafeWhatsApp ? null : await getCustomerById(invoice.customerId);
    const sent = await confirmInvoiceSent(invoiceId);
    const figures = reminderFigures(Number(sent.outstandingAmount), sent.dueDate, settings.upiId);
    const message = `Hello, your invoice for ${figures.amountText} is due on ${figures.dueDateText}. Pay by UPI to ${figures.upiId}.`;
    return NextResponse.json({ invoice: sent, whatsapp_url: buildWhatsAppLink(message, customer?.phone), message });
  } catch (error) {
    if (error instanceof InvoiceServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Could not confirm this invoice.' }, { status: 500 });
  }
}
