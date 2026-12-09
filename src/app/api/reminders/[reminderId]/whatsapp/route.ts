import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { isReminderError, previewWhatsAppReminder, sendWhatsAppReminder } from '@/modules/reminders';

type Context = { params: Promise<{ reminderId: string }> };

function errorResponse(error: unknown) {
  if (isReminderError(error)) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error('[reminders/whatsapp] Operation failed');
  return NextResponse.json({ error: 'Could not update the WhatsApp reminder. Refresh its status before trying again.' }, { status: 500 });
}

export async function GET(request: Request, { params }: Context) {
  const userId = await getAuthenticatedUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return NextResponse.json(await previewWhatsAppReminder((await params).reminderId, userId), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const userId = await getAuthenticatedUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  try {
    return NextResponse.json({ reminder: await sendWhatsAppReminder((await params).reminderId, userId, input) });
  } catch (error) {
    return errorResponse(error);
  }
}
