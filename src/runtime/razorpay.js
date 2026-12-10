// Razorpay Payment Buttons: same buttons as the original site, but nothing loads until the visitor
// shows intent (hover / touch / focus on a plan button), so PageSpeed is unaffected.
// Inlined into every page by scripts/prerender.mjs (the plan map below is filled in from SITE.razorpay).
(function (w, d) {
  var PLANS = __PLANS__;
  var SRC = 'https://checkout.razorpay.com/v1/payment-button.js';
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
    if (!attribution?.token) {
      console.warn('Elysium checkout token unavailable. Opening the Razorpay Payment Button.');
      return false;
    }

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
    return true;
  }

  // Hidden <div id="plan-container"><form id="plan-form"><script data-payment_button_id></form></div>,
  // exactly the markup the live site's script builds.
  function mount(plan) {
    var id = plan + '-container';
    var wrap = d.getElementById(id);
    if (wrap) return wrap.querySelector('form');
    wrap = d.createElement('div');
    wrap.id = id;
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px;overflow:hidden';
    var form = d.createElement('form');
    form.id = plan + '-form';
    var s = d.createElement('script');
    s.src = SRC;
    s.async = true;
    s.setAttribute('data-payment_button_id', PLANS[plan]);
    form.appendChild(s);
    wrap.appendChild(form);
    d.body.appendChild(wrap);
    return form;
  }

  function planOf(el) {
    var b = el && el.closest && el.closest('[data-pay]');
    var p = b && b.getAttribute('data-pay');
    return p && PLANS[p] ? { btn: b, plan: p } : null;
  }

  function warm(e) {
    var t = planOf(e.target);
    if (t) mount(t.plan);
  }
  d.addEventListener('pointerover', warm, { passive: true });
  d.addEventListener('touchstart', warm, { passive: true });
  d.addEventListener('focusin', warm);

  var checkoutPending = false;
  d.addEventListener('click', async function (e) {
    var t = planOf(e.target);
    if (!t) return;
    e.preventDefault();
    if (checkoutPending) return;
    checkoutPending = true;
    w.metaPixel?.initiateCheckout();
    // Remember the plan so /thank-you/ can show its name and price after Razorpay redirects back
    try { var v = JSON.stringify({ plan: t.plan, t: Date.now() }); sessionStorage.setItem('yr_last_plan', v); localStorage.setItem('yr_last_plan', v); } catch (x) {}
    var btn = t.btn;
    btn.setAttribute('aria-busy', 'true');
    function release() {
      checkoutPending = false;
      btn.removeAttribute('aria-busy');
    }
    try {
      if (await openAttributedCheckout(t.plan, release)) return;
    } catch (error) {
      // The original Payment Button is still available if checkout setup fails.
      console.warn('Attributed Razorpay checkout unavailable. Opening the Payment Button.', error.message);
    }
    var form = mount(t.plan);
    var tries = 0;
    var iv = setInterval(function () {
      var rz = form.querySelector('.razorpay-payment-button a, .razorpay-payment-button button');
      if (rz) {
        clearInterval(iv);
        release();
        rz.click();
        return;
      }
      if (++tries > 80) {
        // Razorpay didn't load (blocked / offline): fall back to the button's own link (WhatsApp)
        clearInterval(iv);
        release();
        var href = btn.getAttribute('href');
        if (href && href.charAt(0) !== '#') w.open(href, '_blank', 'noopener');
      }
    }, 100);
  });
})(window, document);
