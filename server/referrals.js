import { connect, Customer } from './db.js';
import { razorpayPayment } from './landing.js';
import { isReferralId } from '../src/runtime/referrals.js';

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

export async function creditReferral(customerId, paymentId) {
  if (!isReferralId(customerId) || typeof paymentId !== 'string' || !/^pay_[A-Za-z0-9]{6,30}$/.test(paymentId)) return 400;

  await connect();
  if (!await Customer.exists({ customerId })) return 404;
  if (await Customer.exists({ referralPaymentIds: paymentId })) return 204;

  const { status, body } = await razorpayPayment(paymentId);
  if (status !== 200) return status;
  if (body.id !== paymentId || body.status !== 'captured' || !(body.amount > 0)) return 409;

  await Customer.init();
  try {
    // The filter prevents a second credit to this customer. The unique index
    // prevents the same payment from being credited to a different customer.
    await Customer.updateOne(
      { customerId, referralPaymentIds: { $ne: paymentId } },
      { $addToSet: { referralPaymentIds: paymentId }, $inc: { refCount: 1 } },
    );
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.referralPaymentIds) throw error;
  }
  return 204;
}
