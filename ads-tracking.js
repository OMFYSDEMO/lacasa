/*
 * Lacasa Homestay: Google Ads conversion tracking.
 * Include on every page, after the page content:
 *   <script src="/ads-tracking.js" defer></script>
 *
 * Does nothing until ADS_ID and the conversion labels below are filled in
 * from Google Ads (Goals > Conversions > each action > Tag setup > "Use Google tag").
 *
 * Tracks:
 *   1. WhatsApp clicks (any link to wa.me or api.whatsapp.com)
 *   2. Phone clicks (tel: links)
 *   3. Enquiry form sent: the form script must dispatch
 *        document.dispatchEvent(new CustomEvent('lacasa:enquiry-sent',
 *          { detail: { email: '...', phone: '...' } }));
 *      only after the server confirms the enquiry was saved.
 */
(function () {
  var ADS_ID = 'AW-XXXXXXXXXX';            // TODO: Google Ads tag ID
  var LABELS = {
    enquiry:  'XXXXXXXXXXXXXXXXXXX',       // TODO: "Enquiry form sent" label
    whatsapp: 'XXXXXXXXXXXXXXXXXXX',       // TODO: "WhatsApp click" label
    call:     'XXXXXXXXXXXXXXXXXXX'        // TODO: "Click-to-call" label
  };
  var VALUES = { enquiry: 1000, whatsapp: 600, call: 600 }; // INR, placeholders

  if (ADS_ID.indexOf('XXXX') !== -1) return; // not configured yet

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
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ADS_ID;
  document.head.appendChild(s);
  window.gtag('js', new Date());
  window.gtag('config', ADS_ID, { allow_enhanced_conversions: true });

  function convert(kind, extra) {
    var p = { send_to: ADS_ID + '/' + LABELS[kind], value: VALUES[kind], currency: 'INR' };
    if (extra) for (var k in extra) p[k] = extra[k];
    window.gtag('event', 'conversion', p);
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^(https?:)?\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href)) convert('whatsapp');
    else if (/^tel:/i.test(href)) convert('call');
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
