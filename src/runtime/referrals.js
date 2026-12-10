export const REFERRAL_STORAGE_KEY = 'yr_ref_by_id';

export function isReferralId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
