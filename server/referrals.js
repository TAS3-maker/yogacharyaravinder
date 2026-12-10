import { connect, Customer } from './db.js';
import { isReferralId, isReferralVisitId } from '../src/runtime/referrals.js';

export async function registerReferralCustomer(customerId) {
  if (!isReferralId(customerId)) return 400;

  await connect();
  const filter = { customerId };
  if (await Customer.exists(filter)) return 204;

  const { GHL_API_KEY, LOCATION_ID } = process.env;
  if (!GHL_API_KEY || !LOCATION_ID) return 503;

  let contact;
  try {
    const response = await fetch(`https://services.leadconnectorhq.com/contacts/${customerId}`, {
      headers: { Authorization: `Bearer ${GHL_API_KEY}`, Version: '2021-07-28', Accept: '*/*' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if ([400, 404, 422].includes(response.status)) return 404;
    if (!response.ok) return 502;
    ({ contact } = await response.json());
  } catch {
    return 502;
  }

  if (contact?.id !== customerId || contact.locationId !== LOCATION_ID) return 404;
  const name = [contact.firstName, contact.lastName]
    .map((part) => typeof part === 'string' ? part.trim() : '')
    .filter(Boolean)
    .join(' ');

  // Wait for the unique index before accepting concurrent upserts.
  await Customer.init();
  try {
    await Customer.updateOne(filter, { $setOnInsert: { name, refCount: 0 } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.customerId) throw error;
  }
  return 204;
}

export async function referralLeaderboard() {
  await connect();
  return Customer.find().sort({ refCount: -1, _id: 1 }).select('name refCount').lean();
}

export async function creditReferral(customerId, visitId) {
  if (!isReferralId(customerId) || !isReferralVisitId(visitId)) return 400;

  await connect();
  if (!await Customer.exists({ customerId })) return 404;
  await Customer.init();
  try {
    await Customer.updateOne(
      { customerId, referralVisitIds: { $ne: visitId } },
      { $addToSet: { referralVisitIds: visitId }, $inc: { refCount: 1 } },
    );
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.referralVisitIds) throw error;
  }
  return 204;
}
