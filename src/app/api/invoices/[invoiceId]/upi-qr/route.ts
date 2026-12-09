import QRCode from 'qrcode';
import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { InvoiceServiceError, getInvoiceById } from '@/modules/invoices';
import { getWorkspaceSettings } from '@/modules/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ invoiceId: string }> }
) {
  const userId = await getAuthenticatedUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { invoiceId } = await params;

  let remainingBalance: number;
  let upiId: string;
  try {
    const [invoice, settings] = await Promise.all([getInvoiceById(invoiceId), getWorkspaceSettings()]);
    remainingBalance = Number(invoice.outstandingAmount);
    upiId = settings.upiId.trim();
  } catch (e) {
    if (e instanceof InvoiceServiceError) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }

  if (!Number.isFinite(remainingBalance)) {
    return NextResponse.json({ error: 'Invoice balance unavailable' }, { status: 500 });
  }

  if (remainingBalance <= 0) {
    return NextResponse.json(
      { error: 'Invoice has no outstanding balance' },
      { status: 409 }
    );
  }

  if (!upiId) {
    return NextResponse.json(
      { error: 'Set a UPI ID in settings before generating a QR code' },
      { status: 409 }
    );
  }

  const amount = remainingBalance.toFixed(2);
  const params_ = new URLSearchParams({
    pa: upiId,
    pn: upiId,
    am: amount,
    cu: 'INR',
    tn: `Invoice ${invoiceId}`,
  });
  const upiUri = `upi://pay?${params_.toString()}`;

  let png: Buffer;
  try {
    png = await QRCode.toBuffer(upiUri, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
    });
  } catch {
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }

  return new NextResponse(new Uint8Array(png), {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store',
      'Content-Disposition': `inline; filename="invoice-${invoiceId}-upi-qr.png"`,
    },
  });
}
