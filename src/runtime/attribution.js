const apiKey = import.meta.env.VITE_ELYSIUM_PUBLISHABLE_KEY?.trim();
const apiBaseUrl = import.meta.env.VITE_ELYSIUM_API_BASE_URL?.trim();

const attributionEnabled = /^pk_(live|test)_[A-Za-z0-9_-]+$/.test(apiKey || '') && Boolean(apiBaseUrl);

let tracking;

function loadAttribution() {
  if (!attributionEnabled) return;
  tracking ??= import('elysium-attribution').then(({ default: sdk }) => {
    sdk.init({ apiKey, apiBaseUrl, autoTrack: false });
    return sdk;
  }).catch(() => {
    tracking = undefined;
  });
  return tracking;
}

export function startAttribution() {
  return loadAttribution()?.then((sdk) => {
    // Send marketing parameters via dedicated fields and omit query strings from page and referrer URLs.
    return sdk?.recordTouch({
      customData: {
        landingPage: location.origin + location.pathname,
        referrer: document.referrer ? new URL(document.referrer).origin : null,
      },
    });
  }).catch(() => {});
}

export async function checkoutAttributionToken(touch) {
  await touch;
  const sdk = await loadAttribution();
  const session = await sdk?.createCheckoutSession();
  const token = session?.data?.token;
  // The SDK can return a local placeholder when its API is unavailable.
  if (typeof token === 'string' && !token.startsWith('tok_local_')) return token;
}

// Links the current visitor to the buyer's email / phone (entered in the checkout details form).
export async function identifyVisitor(details) {
  const sdk = await loadAttribution();
  await sdk?.identify(details).catch(() => {});
}

export async function recordAttributedPayment(payment) {
  // Razorpay reports "authorized" for a few seconds before auto-capture: both mean the visitor paid.
  if (!['captured', 'authorized'].includes(payment.status) || !Number.isFinite(payment.amount) || payment.amount <= 0) return;
  let checkoutToken;
  try { checkoutToken = sessionStorage.getItem('yr_checkout_token_' + payment.id) || undefined; } catch {}
  const sdk = await loadAttribution();
  await sdk?.createOrder({
    externalId: payment.id,
    currency: payment.currency,
    grossAmount: payment.amount,
    netAmount: payment.amount,
    checkoutToken,
  }).catch(() => {});
}
