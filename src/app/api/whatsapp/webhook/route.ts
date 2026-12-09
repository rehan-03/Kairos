import { getWhatsAppCloudConfig, isValidWhatsAppSignature, readWhatsAppStatuses } from '@/lib/whatsapp-cloud';
import { applyWhatsAppStatus } from '@/modules/reminders';

export function GET(request: Request) {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!verifyToken) {
    return new Response('Set WHATSAPP_VERIFY_TOKEN for this deployment.', { status: 503 });
  }
  const query = new URL(request.url).searchParams;
  const challenge = query.get('hub.challenge');
  if (query.get('hub.mode') !== 'subscribe' || query.get('hub.verify_token') !== verifyToken || !challenge) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge, { headers: { 'Cache-Control': 'no-store' } });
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
