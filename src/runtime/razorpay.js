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

  // Attribution (token + CMS page) is requested as soon as a plan is clicked, while the visitor fills in
  // the details form, so it is usually ready by the time they press "Proceed to Pay".
  function startAttribution() {
    var ready = new AbortController();
    var timer;
    return Promise.race([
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
    ]).catch(function () {}).finally(function () {
      clearTimeout(timer);
      ready.abort();
    });
  }

  /* ---------------------------------------------------------------- User details form */
  var STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
    'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
    'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra',
    'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
    'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var CSS = '.yrd{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:16px;font-family:inherit}'
    + '.yrd__box{width:100%;max-width:360px;max-height:100%;display:flex;flex-direction:column;background:#fff;border-radius:6px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)}'
    + '.yrd__top{background:#7fc495;color:#fff;padding:14px 16px 30px}'
    + '.yrd__lbl{font-size:13px;font-weight:600;opacity:.95;margin:0 0 14px}'
    + '.yrd__brand{display:flex;align-items:center;gap:12px}'
    + '.yrd__back{background:none;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:4px 6px 4px 0}'
    + '.yrd__logo{width:46px;height:46px;border-radius:8px;background:#fff;object-fit:cover}'
    + '.yrd__name{font-size:19px;font-weight:700;margin:0}'
    + '.yrd__body{margin-top:-16px;background:#fff;border-radius:16px 16px 0 0;padding:22px 16px 12px;overflow:auto}'
    + '.yrd__f{display:block;margin:0 0 14px}'
    + '.yrd__f input,.yrd__f select{width:100%;box-sizing:border-box;height:48px;border:1px solid #d5d9de;border-radius:8px;padding:0 12px;font:inherit;font-size:15px;color:#1b1b1b;background:#fff}'
    + '.yrd__f input:focus,.yrd__f select:focus{outline:none;border-color:#4a9a66;box-shadow:0 0 0 3px rgba(74,154,102,.18)}'
    + '.yrd__f[data-bad] input,.yrd__f[data-bad] select{border-color:#d93025}'
    + '.yrd__ph{display:flex}.yrd__ph span{display:flex;align-items:center;padding:0 10px;border:1px solid #d5d9de;border-right:0;border-radius:8px 0 0 8px;background:#f6f7f8;color:#444;font-size:15px}'
    + '.yrd__ph input{border-radius:0 8px 8px 0}'
    + '.yrd__err{display:none;color:#d93025;font-size:12px;margin-top:4px}.yrd__f[data-bad] .yrd__err{display:block}'
    + '.yrd__t{display:block;font-size:13px;color:#555;margin:0 0 6px}.yrd__t b{color:#d93025;font-weight:400}'
    + '.yrd__foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-top:1px solid #eee;background:#fff}'
    + '.yrd__price{font-size:16px;font-weight:600;color:#1b1b1b;white-space:nowrap}'
    + '.yrd__go{flex:1;max-width:220px;height:46px;border:0;border-radius:8px;background:#111;color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer}'
    + '.yrd__go[disabled]{opacity:.6;cursor:default}';

  // Price shown in the form footer: the admin's value embedded in the page (the server still decides the amount).
  function priceOf(plan) {
    try {
      var c = JSON.parse(d.getElementById('cms-data')?.textContent || 'null') || {};
      var item = [].concat(c.plans || [], c.trial || []).find(function (x) { return x.pay === plan; });
      var n = Number(item && item.price);
      if (n > 0) return '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } catch (x) {}
    return '';
  }

  function field(label, control, error) {
    return '<label class="yrd__f"><span class="yrd__t">' + label + ' <b>*</b></span>' + control
      + '<span class="yrd__err" role="alert">' + error + '</span></label>';
  }

  // Resolves { name, email, phone, state } or null if the visitor closes the form.
  function askDetails(plan) {
    return new Promise(function (resolve) {
      if (!d.getElementById('yrd-css')) {
        var st = d.createElement('style');
        st.id = 'yrd-css';
        st.textContent = CSS;
        d.head.appendChild(st);
      }
      var saved = {};
      try { saved = JSON.parse(sessionStorage.getItem('yr_details') || '{}') || {}; } catch (x) {}
      var esc = function (v) { return String(v || '').replace(/[&"<>]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
      var price = priceOf(plan);
      var logo = d.querySelector('link[rel~="icon"]')?.href || '';
      var root = d.createElement('div');
      root.className = 'yrd';
      root.innerHTML = '<form class="yrd__box" role="dialog" aria-modal="true" aria-labelledby="yrd-title" novalidate>'
        + '<div class="yrd__top"><p class="yrd__lbl">User Details</p><div class="yrd__brand">'
        + '<button type="button" class="yrd__back" aria-label="Close">&larr;</button>'
        + (logo ? '<img class="yrd__logo" src="' + esc(logo) + '" alt="" width="46" height="46">' : '')
        + '<p class="yrd__name" id="yrd-title">Yogacharya Ravinder</p></div></div>'
        + '<div class="yrd__body">'
        + field('Email', '<input name="email" type="email" autocomplete="email" inputmode="email" maxlength="120" value="' + esc(saved.email) + '">', 'Enter a valid email address')
        + field('WhatsApp No', '<div class="yrd__ph"><span>+91</span><input name="phone" type="tel" autocomplete="tel-national" inputmode="numeric" maxlength="14" placeholder="10-digit mobile number" value="' + esc(saved.phone) + '"></div>', 'Enter a valid 10-digit mobile number')
        + field('Name', '<input name="name" type="text" autocomplete="name" maxlength="80" value="' + esc(saved.name) + '">', 'Enter your name')
        + field('State', '<select name="state" autocomplete="address-level1"><option value="">Select state</option>'
          + STATES.map(function (s) { return '<option' + (s === saved.state ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>', 'Select your state')
        + '</div><div class="yrd__foot"><span class="yrd__price">' + price + '</span>'
        + '<button type="submit" class="yrd__go">Proceed to Pay</button></div></form>';
      d.body.appendChild(root);
      var form = root.firstChild;
      var lastFocus = d.activeElement;
      var bodyOverflow = d.body.style.overflow;
      d.body.style.overflow = 'hidden';

      function done(value) {
        d.removeEventListener('keydown', onKey);
        root.remove();
        d.body.style.overflow = bodyOverflow;
        lastFocus?.focus?.();
        resolve(value);
      }
      function onKey(e) { if (e.key === 'Escape') done(null); }
      d.addEventListener('keydown', onKey);
      root.addEventListener('click', function (e) { if (e.target === root) done(null); });
      form.querySelector('.yrd__back').addEventListener('click', function () { done(null); });

      function mark(name, bad) {
        var f = form.elements[name].closest('.yrd__f');
        if (bad) f.setAttribute('data-bad', ''); else f.removeAttribute('data-bad');
        form.elements[name].setAttribute('aria-invalid', bad ? 'true' : 'false');
        return bad;
      }
      function read() {
        var phone = form.elements.phone.value.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
        return {
          email: form.elements.email.value.trim().toLowerCase(),
          phone: phone,
          name: form.elements.name.value.trim().replace(/\s+/g, ' '),
          state: form.elements.state.value,
        };
      }
      function check(v) {
        var bad = [
          mark('email', !EMAIL_RE.test(v.email)) && 'email',
          mark('phone', !/^[6-9]\d{9}$/.test(v.phone)) && 'phone',
          mark('name', v.name.length < 2) && 'name',
          mark('state', STATES.indexOf(v.state) < 0) && 'state',
        ].filter(Boolean);
        return bad;
      }
      form.addEventListener('input', function (e) {
        if (e.target.closest('[data-bad]')) check(read());
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = read();
        var bad = check(v);
        if (bad.length) { form.elements[bad[0]].focus(); return; }
        try { sessionStorage.setItem('yr_details', JSON.stringify(v)); } catch (x) {}
        done(v);
      });
      (form.elements.email.value ? form.elements.phone : form.elements.email).focus();
    });
  }

  async function openAttributedCheckout(plan, details, attributionPending, release) {
    var attribution = await attributionPending;
    // No page key = the site script never loaded: let the Payment Button handle it.
    if (!attribution?.page) {
      console.warn('Checkout setup unavailable. Opening the Razorpay Payment Button.');
      return false;
    }
    if (!attribution.token) console.warn('Elysium checkout token unavailable. Continuing without it.');
    // Links this visitor to the buyer's email/phone in attribution (also matches the Razorpay webhook).
    w.yrIdentify?.({ email: details.email, phone: '+91' + details.phone });

    var order = await Promise.all([
      fetch('/api/razorpay-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: attribution.page, plan: plan, attribution_token: attribution.token, customer: details }),
        signal: AbortSignal.timeout(6000),
      }).then(function (response) {
        if (!response.ok) throw new Error('Razorpay order unavailable (HTTP ' + response.status + ')');
        return response.json();
      }),
      loadCheckout(),
    ]).then(function (results) { return results[0]; });
    var checkout = new w.Razorpay(Object.assign({}, order, {
      name: 'Yogacharya Ravinder',
      prefill: { name: details.name, email: details.email, contact: '+91' + details.phone },
      modal: { ondismiss: release },
      handler: function (payment) {
        try {
          if (attribution.token) w.sessionStorage.setItem('yr_checkout_token_' + payment.razorpay_payment_id, attribution.token);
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
    var attributionPending = startAttribution();
    var details = await askDetails(t.plan);
    if (!details) { release(); return; }
    try {
      if (await openAttributedCheckout(t.plan, details, attributionPending, release)) return;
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
