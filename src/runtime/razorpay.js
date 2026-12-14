// Inlined by the site build. Checkout loads when a customer selects a plan.
(function (w, d) {
  var checkoutScript;

  function loadCheckout() {
    if (w.Razorpay) return Promise.resolve();
    if (!checkoutScript) {
      checkoutScript = new Promise(function (resolve, reject) {
        var script = d.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        function failed() {
          clearTimeout(timeout);
          script.remove();
          reject(new Error('Razorpay Checkout unavailable'));
        }
        var timeout = setTimeout(failed, 5000);
        script.onerror = failed;
        script.onload = function () {
          clearTimeout(timeout);
          if (w.Razorpay) resolve();
          else failed();
        };
        d.head.appendChild(script);
      }).catch(function (error) {
        checkoutScript = undefined;
        throw error;
      });
    }
    return checkoutScript;
  }

  async function openAttributedCheckout(plan, release) {
    var attribution;
    var timer;
    var ready = new AbortController();
    try {
      attribution = await Promise.race([
        (async function () {
          // A prerendered payment button can be clicked before the entry module runs.
          if (!w.yrCheckoutAttribution && d.readyState !== 'complete') {
            await new Promise(function (resolve) {
              d.addEventListener('DOMContentLoaded', resolve, { once: true, signal: ready.signal });
            });
          }
          if (!ready.signal.aborted) return w.yrCheckoutAttribution?.();
        })(),
        // The touch and checkout-session requests can each take up to 8 seconds.
        new Promise(function (resolve) { timer = setTimeout(resolve, 17000); }),
      ]);
    } finally {
      clearTimeout(timer);
      ready.abort();
    }
    if (!attribution?.token) throw new Error('Elysium checkout token unavailable');

    var order = await Promise.all([
      fetch('/api/razorpay-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: attribution.page, plan: plan, attribution_token: attribution.token }),
        signal: AbortSignal.timeout(6000),
      }).then(function (response) {
        if (!response.ok) throw new Error('Razorpay order unavailable (HTTP ' + response.status + ')');
        return response.json();
      }),
      loadCheckout(),
    ]).then(function (results) { return results[0]; });
    var checkout = new w.Razorpay(Object.assign({}, order, {
      name: 'Yogacharya Ravinder',
      notes: { attribution_token: attribution.token },
      modal: { ondismiss: release },
      handler: function (payment) {
        try {
          w.sessionStorage.setItem('yr_checkout_token_' + payment.razorpay_payment_id, attribution.token);
        } catch {}
        var query = new URLSearchParams({ plan: plan, razorpay_payment_id: payment.razorpay_payment_id });
        w.location.assign('/thank-you/?' + query);
      },
    }));
    checkout.open();
  }

  var checkoutPending = false;
  d.addEventListener('click', async function (e) {
    var btn = e.target.closest?.('[data-pay]');
    var plan = btn?.getAttribute('data-pay');
    if (!plan) return;
    e.preventDefault();
    if (checkoutPending) return;
    checkoutPending = true;
    w.metaPixel?.initiateCheckout();
    // Remember the plan so /thank-you/ can show its name and price after Razorpay redirects back
    try { var v = JSON.stringify({ plan, t: Date.now() }); sessionStorage.setItem('yr_last_plan', v); localStorage.setItem('yr_last_plan', v); } catch (x) {}
    btn.setAttribute('aria-busy', 'true');
    function release() {
      checkoutPending = false;
      btn.removeAttribute('aria-busy');
    }
    try {
      await openAttributedCheckout(plan, release);
    } catch (error) {
      release();
      console.warn('Attributed Razorpay checkout unavailable', error);
      w.alert('Checkout could not start. Please try again.');
    }
  });
})(window, document);
