import { randomUUID } from 'node:crypto';
import { connect, Customer, ReferralResults } from './db.js';
import { isReferralId, isReferralVisitId } from '../src/runtime/referrals.js';

const pointsFields = 'name refCount pointsAdjustment';
const registrationFields = pointsFields + ' removedAt referralVisitIds';
const homeVisitPrefix = 'home:';
const activeParticipant = { removedAt: null };
const ownerContactId = 's0NhxzYYCeDV8sEvssql';
const withPoints = (customer) => ({
  ...customer,
  points: Math.max(0, (customer.refCount ?? 0) + (customer.pointsAdjustment ?? 0)),
});
const withVisitCount = ({ referralVisitIds = [], removedAt, ...customer }) => ({
  ...withPoints(customer),
  homepageVisits: referralVisitIds.filter((id) => id.startsWith(homeVisitPrefix)).length,
});

export async function registerReferralCustomer(customerId) {
  if (!isReferralId(customerId)) return { status: 400 };

  await connect();
  const filter = { customerId };
  const readCustomer = () => Customer.findOne(filter).select(registrationFields).lean();
  const existing = await readCustomer();
  if (existing?.removedAt) {
    // Remove any archived placement before making this participant visible again.
    await ReferralResults.updateOne({ _id: 'current', winnerIds: String(existing._id) }, { $set: { winnerIds: [] } });
    const restored = await Customer.findOneAndUpdate(
      { ...filter, removedAt: existing.removedAt },
      { $unset: { removedAt: 1 } },
      { new: true },
    ).select(registrationFields).lean();
    const customer = restored ?? await readCustomer();
    return customer && !customer.removedAt
      ? { status: 200, customer: withVisitCount(customer), restored: !!restored }
      : { status: 404 };
  }
  if (existing) return { status: 200, customer: withVisitCount(existing) };

  const { GHL_API_KEY, LOCATION_ID } = process.env;
  if (!GHL_API_KEY || !LOCATION_ID) return { status: 503 };

  let contact;
  try {
    const response = await fetch(`https://services.leadconnectorhq.com/contacts/${customerId}`, {
      headers: { Authorization: `Bearer ${GHL_API_KEY}`, Version: '2021-07-28', Accept: '*/*' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if ([400, 404, 422].includes(response.status)) return { status: 404 };
    if (!response.ok) return { status: 502 };
    ({ contact } = await response.json());
  } catch {
    return { status: 502 };
  }

  if (contact?.id !== customerId || contact.locationId !== LOCATION_ID) return { status: 404 };
  const name = [contact.firstName, contact.lastName]
    .map((part) => typeof part === 'string' ? part.trim() : '')
    .filter(Boolean)
    .join(' ');

  // Wait for the unique index before accepting concurrent upserts.
  await Customer.init();
  let created = false;
  try {
    const result = await Customer.updateOne(filter, { $setOnInsert: { name, refCount: 0 } }, { upsert: true });
    created = result.upsertedCount > 0;
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.customerId) throw error;
  }
  const customer = await readCustomer();
  return customer && !customer.removedAt ? { status: 200, customer: withVisitCount(customer), created } : { status: 404 };
}

export async function addManualReferralParticipant(name) {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length > 120) return null;

  await Customer.init();
  const customerId = randomUUID();
  const { _id, refCount } = await Customer.create({ customerId, name: trimmedName, manual: true });
  return withPoints({ _id, customerId, name: trimmedName, refCount, manual: true });
}

export async function referralLeaderboard({ includeContactIds = false } = {}) {
  await connect();
  const filter = includeContactIds ? activeParticipant : { ...activeParticipant, customerId: { $ne: ownerContactId } };
  const [customers, results] = await Promise.all([
    Customer.find(filter).sort({ _id: 1 }).select(includeContactIds ? pointsFields + ' customerId manual' : pointsFields).lean(),
    ReferralResults.findById('current').lean(),
  ]);
  const standings = customers.map(withPoints)
    .sort((a, b) => b.points - a.points)
    .map((participant, index) => ({ ...participant, pointsRank: index + 1 }));
  const winnerIds = results?.winnerIds ?? [];
  if (winnerIds.length === 0) return { standings, winnerIds };

  const participants = new Map(standings.map((participant) => [String(participant._id), participant]));
  const winners = winnerIds.map((id) => participants.get(id));
  if (winners.some((winner) => !winner)) return { standings, winnerIds: [] };
  for (const id of winnerIds) participants.delete(id);
  return { standings: [...winners, ...participants.values()], winnerIds };
}

export async function removeReferralParticipant(id) {
  if (!/^[0-9a-f]{24}$/.test(id)) return 400;
  const result = await Customer.updateOne({ _id: id, ...activeParticipant }, { $set: { removedAt: new Date() } });
  return result.matchedCount ? 204 : 404;
}

export async function setReferralPointsAdjustment(id, adjustment) {
  if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id) || !Number.isSafeInteger(adjustment)) {
    return { status: 400, error: 'Select a participant and enter a whole-number adjustment.' };
  }
  const customer = await Customer.findOneAndUpdate({ _id: id, ...activeParticipant }, { $set: { pointsAdjustment: adjustment } }, { new: true })
    .select(pointsFields).lean();
  return customer ? { customer: withPoints(customer) } : { status: 404, error: 'Participant not found.' };
}

export async function publishReferralResults(winnerIds, userId) {
  if (!Array.isArray(winnerIds) || ![0, 3].includes(winnerIds.length)
    || !winnerIds.every((id) => typeof id === 'string' && /^[0-9a-f]{24}$/.test(id))
    || new Set(winnerIds).size !== winnerIds.length) {
    return 'Select three different participants for first, second, and third place.';
  }
  if (winnerIds.length && await Customer.countDocuments({ _id: { $in: winnerIds }, ...activeParticipant }) !== winnerIds.length) {
    return 'A selected participant is no longer available. Reload the page and try again.';
  }
  await ReferralResults.updateOne({ _id: 'current' }, { $set: { winnerIds, updatedBy: String(userId) } }, { upsert: true });
  return null;
}

export async function creditReferral(customerId, visitId, stage = 'thank-you') {
  if (!isReferralId(customerId) || !isReferralVisitId(visitId) || !['home', 'thank-you'].includes(stage)) return 400;

  await connect();
  if (!await Customer.exists({ customerId, ...activeParticipant })) return 404;
  await Customer.init();
  const homeId = homeVisitPrefix + visitId;
  const homeOnly = stage === 'home';
  const existingIds = { $ifNull: ['$referralVisitIds', []] };
  const earnedIds = homeOnly ? [homeId] : [homeId, visitId];
  // The original visit ID still marks completion, including credits from before homepage tracking.
  const increment = homeOnly ? 1 : { $cond: [{ $in: [homeId, existingIds] }, 1, 2] };
  try {
    await Customer.updateOne(
      { customerId, ...activeParticipant, referralVisitIds: { $nin: homeOnly ? [homeId, visitId] : [visitId] } },
      [{ $set: {
        referralVisitIds: { $setUnion: [existingIds, earnedIds] },
        refCount: { $add: [{ $ifNull: ['$refCount', 0] }, increment] },
      } }],
      { updatePipeline: true },
    );
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.referralVisitIds) throw error;
  }
  return 204;
}
