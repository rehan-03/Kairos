import { getWhatsAppCloudConfig, isValidWhatsAppSignature, readWhatsAppStatuses } from '@/lib/whatsapp-cloud';
import { applyWhatsAppStatus } from '@/modules/reminders';

export function GET(request: Request) {
  const config = getWhatsAppCloudConfig();
  const query = new URL(request.url).searchParams;
  const challenge = query.get('hub.challenge');
  if (!config || query.get('hub.mode') !== 'subscribe' || query.get('hub.verify_token') !== config.verifyToken || !challenge) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge);
}

export async function POST(request: Request) {
  const config = getWhatsAppCloudConfig();
  if (!config) return new Response(null, { status: 503 });
  const body = Buffer.from(await request.arrayBuffer());
  if (!isValidWhatsAppSignature(body, request.headers.get('x-hub-signature-256'), config.appSecret)) {
    return new Response(null, { status: 403 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(body.toString('utf8'));
  } catch {
    return new Response(null, { status: 400 });
  }
  for (const event of readWhatsAppStatuses(payload, config.phoneId)) {
    await applyWhatsAppStatus(event);
  }
  return new Response(null, { status: 200 });
}
