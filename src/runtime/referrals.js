const REFERRAL_STORAGE_KEY = 'yr_ref_by_id';
const CUSTOMER_STORAGE_KEY = 'yr_ref_customer_id';

export function isReferralId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function isReferralVisitId(value) {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function rememberReferralCustomer(customerId) {
  if (!isReferralId(customerId)) return;
  try { localStorage.setItem(CUSTOMER_STORAGE_KEY, customerId); } catch {}
}

function isSelfReferral(refById) {
  return localStorage.getItem(CUSTOMER_STORAGE_KEY) === refById;
}

function readReferral() {
  const stored = localStorage.getItem(REFERRAL_STORAGE_KEY);
  if (!stored) return null;
  if (isReferralId(stored)) return { refById: stored };
  const referral = JSON.parse(stored);
  return isReferralId(referral?.refById) && isReferralVisitId(referral.visitId) ? referral : null;
}

function saveReferral(refById) {
  const referral = { refById, visitId: crypto.randomUUID(), credited: false };
  localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(referral));
  return referral;
}

export function captureReferral(search) {
  const ids = new URLSearchParams(search).getAll('refById');
  if (ids.length !== 1 || !isReferralId(ids[0])) return;
  try {
    if (isSelfReferral(ids[0])) return;
    if (readReferral()?.refById !== ids[0]) saveReferral(ids[0]);
    void submitReferral('home');
  } catch {}
}

export async function submitReferral(stage = 'thank-you') {
  try {
    let referral = readReferral();
    if (!referral || referral.credited === true || isSelfReferral(referral.refById)) return;
    if (stage === 'home' && referral.homeCredited === true) return;
    if (!referral.visitId) referral = saveReferral(referral.refById);
    const response = await fetch('/api/referrals/credit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refById: referral.refById, visitId: referral.visitId, stage }),
      keepalive: true,
    });
    if (!response.ok) return;
    const current = readReferral();
    if (current?.visitId === referral.visitId) {
      localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify({
        ...current,
        homeCredited: true,
        credited: current.credited === true || stage === 'thank-you',
      }));
    }
    return true;
  } catch {}
}
