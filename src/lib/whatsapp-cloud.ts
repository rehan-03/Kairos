import { createHmac, timingSafeEqual } from 'node:crypto';
import { workspaceOwnerId } from './workspace-access';
import type { ReminderFigures } from './reminder-facts';

export function getWhatsAppCloudConfig() {
  const ownerId = workspaceOwnerId();
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const template = process.env.WHATSAPP_TEMPLATE_NAME?.trim();
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en';
  const version = process.env.WHATSAPP_GRAPH_VERSION?.trim() || 'v27.0';
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!ownerId || !token || !phoneId || !/^\d+$/.test(phoneId) || !template || !appSecret || !verifyToken || !/^v\d+\.\d+$/.test(version)) {
    return null;
  }
  return { ownerId, token, phoneId, template, language, version, appSecret, verifyToken };
}

type Config = NonNullable<ReturnType<typeof getWhatsAppCloudConfig>>;

export function renderWhatsAppTemplate({ amountText, dueDateText, upiId }: ReminderFigures) {
  return `Hello, this is a reminder that your payment of ${amountText} was due on ${dueDateText}. Please pay via UPI to ${upiId}. Thank you.`;
}

export async function submitWhatsAppTemplate(config: Config, reminderId: string, to: string, figures: ReminderFigures): Promise<
  { status: 'accepted'; messageId: string } | { status: 'failed' | 'unknown' }
> {
  try {
    const response = await fetch(`https://graph.facebook.com/${config.version}/${config.phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        biz_opaque_callback_data: reminderId,
        template: {
          name: config.template,
          language: { code: config.language },
          components: [{
            type: 'body',
            parameters: [figures.amountText, figures.dueDateText, figures.upiId].map((text) => ({ type: 'text', text })),
          }],
        },
      }),
    });
    if (!response.ok) return { status: response.status < 500 && response.status >= 400 ? 'failed' : 'unknown' };
    const data = await response.json();
    const messageId = data?.messages?.[0]?.id;
    return typeof messageId === 'string' && messageId ? { status: 'accepted', messageId } : { status: 'unknown' };
  } catch {
    return { status: 'unknown' };
  }
}

export function isValidWhatsAppSignature(body: Buffer, signature: string | null, appSecret: string): boolean {
  if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', appSecret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

export type WhatsAppStatusEvent = {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  reminderId?: string;
};

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function readWhatsAppStatuses(payload: unknown, phoneId: string): WhatsAppStatusEvent[] {
  const root = object(payload);
  if (root.object !== 'whatsapp_business_account') return [];
  const events: WhatsAppStatusEvent[] = [];
  for (const entry of array(root.entry)) {
    for (const change of array(object(entry).changes)) {
      const item = object(change);
      const value = object(item.value);
      if (item.field !== 'messages' || object(value.metadata).phone_number_id !== phoneId) continue;
      for (const raw of array(value.statuses)) {
        const { id, status, biz_opaque_callback_data: reminderId } = object(raw);
        if (typeof id !== 'string' || !id || typeof status !== 'string' || !['sent', 'delivered', 'read', 'failed'].includes(status)) continue;
        events.push({
          id,
          status: status as WhatsAppStatusEvent['status'],
          reminderId: typeof reminderId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reminderId) ? reminderId : undefined,
        });
      }
    }
  }
  return events;
}
