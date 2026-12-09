import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getWhatsAppCloudConfig, isValidWhatsAppSignature, readWhatsAppStatuses, renderWhatsAppTemplate, submitWhatsAppTemplate } from './whatsapp-cloud';
import { reminderFigures } from './reminder-facts';

const reminderId = 'e080bcca-1c81-4fcc-a527-af4bf9ab527a';
const figures = reminderFigures(1030.25, '2026-12-09', 'studio@upi');

beforeEach(() => {
  vi.stubEnv('KAIROS_OWNER_ID', 'workspace-owner');
  vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'provider-token');
  vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123456');
  vi.stubEnv('WHATSAPP_TEMPLATE_NAME', 'payment_reminder');
  vi.stubEnv('WHATSAPP_TEMPLATE_LANGUAGE', 'en');
  vi.stubEnv('WHATSAPP_GRAPH_VERSION', 'v27.0');
  vi.stubEnv('WHATSAPP_APP_SECRET', 'fixture-secret');
  vi.stubEnv('WHATSAPP_VERIFY_TOKEN', 'fixture-verify-token');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('WhatsApp Cloud API', () => {
  it('requires a private workspace and a complete provider configuration', () => {
    expect(getWhatsAppCloudConfig()).toMatchObject({ ownerId: 'workspace-owner', phoneId: '123456' });
    vi.stubEnv('KAIROS_OWNER_ID', '');
    expect(getWhatsAppCloudConfig()).toBeNull();
    vi.stubEnv('KAIROS_OWNER_ID', 'workspace-owner');
    vi.stubEnv('WHATSAPP_APP_SECRET', '');
    expect(getWhatsAppCloudConfig()).toBeNull();
  });

  it('previews and submits the exact figures, including paise, using the configured template', async () => {
    const post = vi.fn().mockResolvedValue(Response.json({ messages: [{ id: 'wamid.test' }] }));
    vi.stubGlobal('fetch', post);
    expect(renderWhatsAppTemplate(figures)).toBe('Hello, this is a reminder that your payment of ₹1,030.25 was due on 9 Dec 2026. Please pay via UPI to studio@upi. Thank you.');
    await expect(submitWhatsAppTemplate(getWhatsAppCloudConfig()!, reminderId, '919822015367', figures)).resolves.toEqual({ status: 'accepted', messageId: 'wamid.test' });
    const [[url, options]] = post.mock.calls;
    expect(url).toBe('https://graph.facebook.com/v27.0/123456/messages');
    expect(options.headers.Authorization).toBe('Bearer provider-token');
    expect(JSON.parse(options.body)).toMatchObject({
      to: '919822015367', type: 'template', biz_opaque_callback_data: reminderId,
      template: { name: 'payment_reminder', language: { code: 'en' }, components: [{ type: 'body', parameters: [
        { type: 'text', text: '₹1,030.25' }, { type: 'text', text: '9 Dec 2026' }, { type: 'text', text: 'studio@upi' },
      ] }] },
    });
  });

  it.each([[400, 'failed'], [503, 'unknown'], [200, 'unknown']])('handles HTTP %i as %s without a valid message ID', async (status, expected) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status })));
    await expect(submitWhatsAppTemplate(getWhatsAppCloudConfig()!, reminderId, '919822015367', figures)).resolves.toEqual({ status: expected });
  });

  it('keeps an ambiguous network error unconfirmed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    await expect(submitWhatsAppTemplate(getWhatsAppCloudConfig()!, reminderId, '919822015367', figures)).resolves.toEqual({ status: 'unknown' });
  });

  it('verifies signed raw payload bytes', () => {
    const body = Buffer.from('{"value":"₹"}');
    const signature = 'sha256=' + createHmac('sha256', 'fixture-secret').update(body).digest('hex');
    expect(isValidWhatsAppSignature(body, signature, 'fixture-secret')).toBe(true);
    expect(isValidWhatsAppSignature(Buffer.from('{}'), signature, 'fixture-secret')).toBe(false);
    expect(isValidWhatsAppSignature(body, 'sha256=00', 'fixture-secret')).toBe(false);
  });

  it('parses only supported message states for the configured sender', () => {
    const change = (phone: string) => ({ field: 'messages', value: { metadata: { phone_number_id: phone }, statuses: [
      { id: 'wamid.test', status: 'delivered', biz_opaque_callback_data: reminderId },
      { id: 'wamid.other', status: 'deleted' },
    ] } });
    expect(readWhatsAppStatuses({ object: 'whatsapp_business_account', entry: [{ changes: [change('999'), change('123456')] }] }, '123456'))
      .toEqual([{ id: 'wamid.test', status: 'delivered', reminderId }]);
    expect(readWhatsAppStatuses(null, '123456')).toEqual([]);
  });
});
