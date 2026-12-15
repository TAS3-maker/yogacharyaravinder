import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { SITE } from '../src/site.config.js';

const datasetId = '2340960359692317';
const deduplicationWindowSeconds = 48 * 60 * 60;

export function metaPurchaseEventId(payment, createdAt) {
  const now = Math.floor(Date.now() / 1000);
  if (payment.status !== 'captured' || !Number.isFinite(payment.amount) || payment.amount <= 0
    || !/^[A-Z]{3}$/.test(payment.currency) || !Number.isInteger(createdAt)
    || createdAt > now || now - createdAt >= deduplicationWindowSeconds) return;

  return 'purchase_' + createHash('sha256').update(payment.id).digest('hex');
}

export async function sendMetaPurchase(req, payment, createdAt, eventId, contact) {
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  const testEventCode = process.env.META_CAPI_TEST_EVENT_CODE?.trim();
  const userAgent = req.get('user-agent');
  if (!accessToken || !userAgent) return false;

  const userData = { client_user_agent: userAgent };
  if (payment.status === 'captured' && contact) {
    const email = typeof contact.email === 'string' ? contact.email.trim().toLowerCase() : '';
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      userData.em = [createHash('sha256').update(email).digest('hex')];
    }
    const phone = typeof contact.phone === 'string' ? contact.phone.trim().replace(/[\s().-]/g, '') : '';
    if (/^\+[1-9]\d{6,14}$/.test(phone)) {
      userData.ph = [createHash('sha256').update(phone.slice(1)).digest('hex')];
    }
  }
  const ip = process.env.VERCEL === '1' ? req.get('x-vercel-forwarded-for') : req.socket.remoteAddress;
  if (ip && isIP(ip)) userData.client_ip_address = ip;
  for (const field of ['fbp', 'fbc']) {
    const cookie = req.cookies?.['_' + field];
    if (typeof cookie === 'string' && /^fb\.\d{1,3}\.\d{10,16}\.[A-Za-z0-9_-]{1,512}$/.test(cookie)) {
      userData[field] = cookie;
    }
  }

  const data = [{
    event_name: 'Purchase',
    event_time: createdAt,
    event_id: eventId,
    action_source: 'website',
    event_source_url: new URL('/thank-you/', SITE.url).href,
    user_data: userData,
    custom_data: { value: payment.amount, currency: payment.currency },
  }];
  try {
    const response = await fetch(`https://graph.facebook.com/v25.0/${datasetId}/events`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, ...(testEventCode && { test_event_code: testEventCode }) }),
      signal: AbortSignal.timeout(3500),
      redirect: 'error',
    });
    const result = await response.json();
    if (response.ok && result.events_received === 1) return true;
    console.warn('Meta Purchase event was not accepted', {
      status: response.status,
      code: Number.isInteger(result.error?.code) ? result.error.code : undefined,
    });
  } catch {
    console.warn('Meta Purchase event request failed');
  }
  return false;
}
