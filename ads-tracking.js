/*
 * Lacasa Homestay: Google Ads conversion tracking.
 * Include on every page, after the page content:
 *   <script src="/ads-tracking.js" defer></script>
 *
 * Loads the Google tag on every page (so Google Ads detects it) and sends events.
 * Ads conversions count once each label below is filled in.
 *
 * Tracks:
 *   1. WhatsApp clicks (any link to wa.me or api.whatsapp.com)
 *   2. Phone clicks (tel: links)
 *   3. "Check availability" clicks: any link with data-cta-check, or whose text says "Check availability"
 *   4. Enquiry form sent: the form script must dispatch
 *        document.dispatchEvent(new CustomEvent('lacasa:enquiry-sent',
 *          { detail: { email: '...', phone: '...' } }));
 *      only after the server confirms the enquiry was saved.
 */
(function () {
  var TAG_ID = 'GT-KV54HQVD';               // Google tag (loads the script)
  var ADS_ID = 'AW-11430895003';            // Google Ads account tag
  // Conversion labels from Google Ads (Goals > Conversions > action > Tag setup).
  // Until a label is filled in, that action still sends a named event but no Ads conversion.
  var LABELS = {
    enquiry:  'toaBCInpuMEdEJu71soq',   // "Enquiry form sent"
    whatsapp: 'qRypCIvJvMEdEJu71soq',   // "WhatsApp click"
    call:     '',   // tel: clicks send a named event only; calls are counted by CALL_LABEL below
    check:    '2umLCKmut8EdEJu71soq'    // "Check availability click"
  };
  var EVENTS = { enquiry: 'generate_lead', whatsapp: 'whatsapp_click', call: 'phone_click', check: 'check_availability_click' };
  var VALUES = { enquiry: 1000, whatsapp: 600, call: 600, check: 200 }; // INR, placeholders

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  // Consent Mode v2: ad storage off by default for EEA/UK/CH visitors, on elsewhere.
  var EEA = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT',
             'LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'];
  window.gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    analytics_storage: 'denied', region: EEA
  });
  window.gtag('consent', 'default', {
    ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted',
    analytics_storage: 'granted'
  });

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + TAG_ID;
  document.head.appendChild(s);
  window.gtag('js', new Date());
  window.gtag('config', ADS_ID, { allow_enhanced_conversions: true });
  // "Calls from website": Google swaps the phone number shown on the page for a
  // forwarding number for visitors from ads, and counts the calls.
  var CALL_LABEL = 'IrMqCLuhvsEdEJu71soq';
  window.gtag('config', ADS_ID + '/' + CALL_LABEL, { phone_conversion_number: '+919746998998' });

  function convert(kind, extra) {
    var base = { value: VALUES[kind], currency: 'INR' };
    if (extra) for (var k in extra) if (extra[k] !== undefined) base[k] = extra[k];
    window.gtag('event', EVENTS[kind], base);
    if (LABELS[kind]) {
      var p = { send_to: ADS_ID + '/' + LABELS[kind] };
      for (var j in base) p[j] = base[j];
      window.gtag('event', 'conversion', p);
    }
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^(https?:)?\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href)) convert('whatsapp');
    else if (/^tel:/i.test(href)) convert('call');
    else if (a.hasAttribute('data-cta-check') ||
             /check availability/i.test(a.textContent || '')) convert('check');
  }, true);

  document.addEventListener('lacasa:enquiry-sent', function (e) {
    var d = (e && e.detail) || {};
    if (d.email || d.phone) {
      var ud = {};
      if (d.email) ud.email = String(d.email).trim().toLowerCase();
      if (d.phone) ud.phone_number = String(d.phone).replace(/[^\d+]/g, '');
      window.gtag('set', 'user_data', ud);
    }
    convert('enquiry', { transaction_id: d.id || undefined });
  });
})();
