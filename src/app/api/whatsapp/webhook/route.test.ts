import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

function verificationRequest(token = 'verify-fixture', mode = 'subscribe') {
  const query = new URLSearchParams({ 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': '4815162342' });
  return new Request(`https://kairos.example/api/whatsapp/webhook?${query}`);
}

describe('Meta webhook verification', () => {
  beforeEach(() => {
    vi.stubEnv('WHATSAPP_VERIFY_TOKEN', 'verify-fixture');
    vi.stubEnv('KAIROS_OWNER_ID', undefined);
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', undefined);
    vi.stubEnv('WHATSAPP_APP_SECRET', undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('echoes the challenge with only the verification token configured', async () => {
    const response = GET(verificationRequest());
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('4815162342');
  });

  it('rejects a mismatched token and unsupported mode', () => {
    expect(GET(verificationRequest('wrong')).status).toBe(403);
    expect(GET(verificationRequest('verify-fixture', 'unsubscribe')).status).toBe(403);
  });

  it('reports a missing token separately', () => {
    vi.stubEnv('WHATSAPP_VERIFY_TOKEN', undefined);
    expect(GET(verificationRequest()).status).toBe(503);
  });

  it('keeps event delivery disabled when only verification is set up', async () => {
    const response = await POST(new Request('https://kairos.example/api/whatsapp/webhook', { method: 'POST', body: '{}' }));
    expect(response.status).toBe(503);
  });
});
