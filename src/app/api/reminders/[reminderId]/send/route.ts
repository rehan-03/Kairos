import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import { isReminderError, sendReminder } from '@/modules/reminders';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ reminderId: string }> },
) {
  const userId = await getAuthenticatedUserId(_request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const reminderId = (await params).reminderId;

  if (!reminderId) {
    return NextResponse.json({ error: 'Reminder id is required' }, { status: 400 });
  }

  try {
    const result = await sendReminder(reminderId);
    return NextResponse.json(result);
  } catch (error) {
    if (isReminderError(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
