(function () {
  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  function qsa(sel, root) {
    return Array.from((root || document).querySelectorAll(sel));
  }

  // Mobile nav
  var toggle = qs('[data-nav-toggle]');
  var nav = qs('[data-nav]');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var isOpen = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    qsa('.nav-link, .nav-cta', nav).forEach(function (link) {
      link.addEventListener('click', function () {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Prefill service select from query string
  var serviceSelect = qs('[data-service-select]');
  if (serviceSelect) {
    var params = new URLSearchParams(window.location.search);
    var service = params.get('service');
    if (service) {
      // Decode pluses if any
      service = service.replace(/\+/g, ' ');
      for (var i = 0; i < serviceSelect.options.length; i++) {
        if (serviceSelect.options[i].text === service) {
          serviceSelect.selectedIndex = i;
          break;
        }
      }
    }
  }

  // Show/hide other service field
  var otherField = qs('[data-other-service-field]');
  function syncOther() {
    if (!serviceSelect || !otherField) return;

    var show = serviceSelect.value === 'Other';
    otherField.hidden = !show;

    var input = qs('input[name="otherService"]', otherField);
    if (input) {
      input.required = false;
      if (!show) input.value = '';
    }
  }
  if (serviceSelect && otherField) {
    syncOther();
    serviceSelect.addEventListener('change', syncOther);
  }

  // Service fee + preferred date/time + Square payment (static-site friendly)
  var feePanel = qs('[data-service-fee-panel]');
  var preferredDate = qs('[data-preferred-date]');
  var preferredTime = qs('[data-preferred-time]');
  var preferredTimeDisplay = qs('[data-preferred-time-display]');
  var payLink = qs('[data-square-checkout-link]');
  var paymentStatusText = qs('[data-payment-status-text]');
  var paymentError = qs('[data-payment-error]');
  var requestSubmit = qs('[data-request-submit]');

  var SERVICE_FEE_AMOUNT_USD = 100;

  var FEE_REQUIRED_SERVICES = {
    'Ethiopian Passport Renewal': true,
    'Ethiopian Origin ID (Yellow Card)': true,
    'Power of Attorney': true
  };

  var PAYMENT_STORAGE_KEY = 'asseye_service_fee_paid';
  var PAYMENT_STORAGE_SERVICE_KEY = 'asseye_service_fee_service';
  var PAYMENT_STORAGE_DATE_KEY = 'asseye_service_fee_preferred_date';
  var PAYMENT_STORAGE_TIME_KEY = 'asseye_service_fee_preferred_time';

  function isFeeRequired(serviceName) {
    return !!FEE_REQUIRED_SERVICES[serviceName];
  }

  function isWeekday(dateStr) {
    if (!dateStr) return false;
    var parts = dateStr.split('-');
    if (parts.length !== 3) return false;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return false;
    var day = d.getDay();
    // 0=Sun, 6=Sat
    return day >= 1 && day <= 5;
  }

  function parseTimeToMinutes(timeStr) {
    if (!timeStr) return null;
    var t = timeStr.split(':');
    if (t.length < 2) return null;
    var h = Number(t[0]);
    var m = Number(t[1]);
    if (!isFinite(h) || !isFinite(m)) return null;
    return h * 60 + m;
  }

  function formatTime12h(timeStr) {
    var mins = parseTimeToMinutes(timeStr);
    if (mins === null) return '';

    var h24 = Math.floor(mins / 60);
    var m = mins % 60;
    var meridiem = h24 >= 12 ? 'PM' : 'AM';

    var h12 = h24 % 12;
    if (h12 === 0) h12 = 12;

    var mm = m < 10 ? '0' + m : String(m);
    return h12 + ':' + mm + ' ' + meridiem;
  }

  function syncPreferredTimeDisplay() {
    if (!preferredTimeDisplay || !preferredTime || !serviceSelect || !feePanel) return;

    var serviceName = serviceSelect.value;
    if (!isFeeRequired(serviceName) || feePanel.hidden) {
      preferredTimeDisplay.hidden = true;
      preferredTimeDisplay.textContent = '';
      return;
    }

    if (!preferredTime.value) {
      preferredTimeDisplay.hidden = true;
      preferredTimeDisplay.textContent = '';
      return;
    }

    // Show a friendly 12-hour time with AM/PM.
    preferredTimeDisplay.textContent = 'Selected: ' + formatTime12h(preferredTime.value);
    preferredTimeDisplay.hidden = false;
  }

  function isValidBusinessTime(timeStr) {
    var mins = parseTimeToMinutes(timeStr);
    if (mins === null) return false;
    var start = 10 * 60;
    var end = 17 * 60;
    return mins >= start && mins <= end;
  }

  function getPaidState() {
    try {
      return window.localStorage.getItem(PAYMENT_STORAGE_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  function clearPaidState() {
    try {
      window.localStorage.removeItem(PAYMENT_STORAGE_KEY);
      window.localStorage.removeItem(PAYMENT_STORAGE_SERVICE_KEY);
      window.localStorage.removeItem(PAYMENT_STORAGE_DATE_KEY);
      window.localStorage.removeItem(PAYMENT_STORAGE_TIME_KEY);
    } catch (e) {}
  }

  function setPaidState(service, dateStr, timeStr) {
    try {
      window.localStorage.setItem(PAYMENT_STORAGE_KEY, 'true');
      window.localStorage.setItem(PAYMENT_STORAGE_SERVICE_KEY, service || '');
      window.localStorage.setItem(PAYMENT_STORAGE_DATE_KEY, dateStr || '');
      window.localStorage.setItem(PAYMENT_STORAGE_TIME_KEY, timeStr || '');
    } catch (e) {}
  }

  function paidStateMatchesCurrent(service, dateStr, timeStr) {
    if (!getPaidState()) return false;
    try {
      return (
        window.localStorage.getItem(PAYMENT_STORAGE_SERVICE_KEY) === (service || '') &&
        window.localStorage.getItem(PAYMENT_STORAGE_DATE_KEY) === (dateStr || '') &&
        window.localStorage.getItem(PAYMENT_STORAGE_TIME_KEY) === (timeStr || '')
      );
    } catch (e) {
      return false;
    }
  }

  function setPaymentStatus(text) {
    if (paymentStatusText) paymentStatusText.textContent = text;
  }

  function setSubmitEnabled(enabled) {
    if (!requestSubmit) return;
    requestSubmit.disabled = !enabled;
    requestSubmit.setAttribute('aria-disabled', enabled ? 'false' : 'true');
  }

  function validateFeeInputs() {
    var serviceName = serviceSelect ? serviceSelect.value : '';
    if (!isFeeRequired(serviceName)) return true;
    var dateStr = preferredDate ? preferredDate.value : '';
    var timeStr = preferredTime ? preferredTime.value : '';
    return isWeekday(dateStr) && isValidBusinessTime(timeStr);
  }

  function syncFeePanel() {
    if (!serviceSelect || !feePanel) return;

    var serviceName = serviceSelect.value;
    var required = isFeeRequired(serviceName);
    feePanel.hidden = !required;

    if (paymentError) paymentError.hidden = true;

    if (!required) {
      clearPaidState();
      setPaymentStatus('Not paid');
      setSubmitEnabled(true);
      if (preferredDate) preferredDate.required = false;
      if (preferredTime) preferredTime.required = false;
      return;
    }

    if (preferredDate) preferredDate.required = true;
    if (preferredTime) preferredTime.required = true;

    var dateStr = preferredDate ? preferredDate.value : '';
    var timeStr = preferredTime ? preferredTime.value : '';

    var paidForThisSelection = paidStateMatchesCurrent(serviceName, dateStr, timeStr);
    if (paidForThisSelection) {
      setPaymentStatus('Paid');
      setSubmitEnabled(true);
    } else {
      setPaymentStatus('Not paid');
      setSubmitEnabled(false);
    }

    syncPreferredTimeDisplay();
  }

  function initPaymentReturnState() {
    var params = new URLSearchParams(window.location.search);
    var paid = params.get('paid');
    if (paid !== '1') return;

    var serviceName = params.get('service') || (serviceSelect ? serviceSelect.value : '');
    var dateStr = params.get('preferredDate') || (preferredDate ? preferredDate.value : '');
    var timeStr = params.get('preferredTime') || (preferredTime ? preferredTime.value : '');

    if (!serviceSelect || !preferredDate || !preferredTime) return;
    if (!serviceName) return;

    // Ensure the form reflects the selection we paid for
    for (var i = 0; i < serviceSelect.options.length; i++) {
      if (serviceSelect.options[i].text === serviceName) {
        serviceSelect.selectedIndex = i;
        break;
      }
    }
    preferredDate.value = dateStr;
    preferredTime.value = timeStr;

    if (isFeeRequired(serviceName) && isWeekday(dateStr) && isValidBusinessTime(timeStr)) {
      setPaidState(serviceName, dateStr, timeStr);
    }
  }

  initPaymentReturnState();

  if (serviceSelect && feePanel) {
    syncFeePanel();
    serviceSelect.addEventListener('change', syncFeePanel);
  }

  if (preferredDate) preferredDate.addEventListener('change', syncFeePanel);
  if (preferredTime) {
    preferredTime.addEventListener('change', syncFeePanel);
    preferredTime.addEventListener('input', syncPreferredTimeDisplay);
  }

  if (payLink) {
    payLink.addEventListener('click', function (e) {
      e.preventDefault();
      if (paymentError) paymentError.hidden = true;

      var serviceName = serviceSelect ? serviceSelect.value : '';
      if (!isFeeRequired(serviceName)) return;

      var dateStr = preferredDate ? preferredDate.value : '';
      var timeStr = preferredTime ? preferredTime.value : '';

      if (!isWeekday(dateStr) || !isValidBusinessTime(timeStr)) {
        if (paymentError) paymentError.hidden = false;
        return;
      }

      // TODO: Replace with your Square Payment Link URL.
      // You can create a Payment Link in Square Dashboard.
      // Configure its redirect URL to: payment-success.html (and optionally a cancel URL).
      var squarePaymentLink = 'https://square.link/u/JTq8622R';

      // Pass data through return URL so we can restore selection after payment.
      var returnUrl =
        'payment-success.html?service=' +
        encodeURIComponent(serviceName) +
        '&preferredDate=' +
        encodeURIComponent(dateStr) +
        '&preferredTime=' +
        encodeURIComponent(timeStr);

      // Best-effort: if your Square link supports ?redirect_url=, this will work.
      // If it does not, set the redirect URL directly inside Square.
      var sep = squarePaymentLink.indexOf('?') >= 0 ? '&' : '?';
      window.location.href = squarePaymentLink + sep + 'redirect_url=' + encodeURIComponent(returnUrl);
    });
  }

  // Demo submit handlers
  function attachDemoSubmit(formSelector) {
    var form = qs(formSelector);
    if (!form) return;

    var success = qs('[data-form-success]', form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      // Gate submit for fee-required services
      var serviceName = serviceSelect ? serviceSelect.value : '';
      if (isFeeRequired(serviceName)) {
        var dateStr = preferredDate ? preferredDate.value : '';
        var timeStr = preferredTime ? preferredTime.value : '';

        if (!isWeekday(dateStr) || !isValidBusinessTime(timeStr)) {
          if (paymentError) paymentError.hidden = false;
          return;
        }

        if (!paidStateMatchesCurrent(serviceName, dateStr, timeStr)) {
          setPaymentStatus('Not paid');
          setSubmitEnabled(false);
          return;
        }
      }

      if (success) {
        success.hidden = false;
      }
      form.reset();
      // keep other field in sync after reset
      syncOther();
      // keep fee panel in sync after reset
      syncFeePanel();
    });
  }

  attachDemoSubmit('[data-request-form]');
  attachDemoSubmit('[data-contact-form]');

  // Testimonials carousel
  var tNext = qs('[data-testimonials-next]');
  var tTrack = qs('[data-testimonials-track]');
  if (tNext && tTrack) {
    tNext.addEventListener('click', function () {
      var firstCard = qs('.t-card', tTrack);
      var cardWidth = firstCard ? firstCard.getBoundingClientRect().width : 320;
      // 14px is the CSS gap
      tTrack.scrollBy({ left: cardWidth + 14, behavior: 'smooth' });
    });
  }
})();
