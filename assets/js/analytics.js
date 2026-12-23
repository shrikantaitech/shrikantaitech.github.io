// Only public pages load this module. Never import it into DentalDesk.
(() => {
  'use strict';
  const id = 'G-5RV4ZN73DK';
  const key = 'sai_analytics_consent';
  const path = location.pathname.replace(/\/index\.html$/, '/');
  const marketing = ['/', '/services.html', '/products.html', '/about.html', '/privacy.html',
    '/dental-clinic-software-pune.html', '/whatsapp-automation-for-clinics-pune.html',
    '/voice-ai-receptionist-for-clinics.html', '/laundry-ai-automation-pune.html'];
  const actions = {
    '/voice-agent-demo/': 'Aditi voice demo',
    '/contact.html': 'Contact',
    '/card/': 'Business card'
  };
  if (!marketing.includes(path) && !Object.hasOwn(actions, path)) return;

  const footer = document.querySelector('.sai-foot nav[aria-label="Footer Company"]');
  if (!footer || document.querySelector('[aria-label="Analytics preferences"]')) return;
  const pageView = marketing.includes(path) && !document.querySelector('form:not(#demo-form)');
  let target, frame;
  const pending = [];
  function readChoice() {
    for (const store of ['sessionStorage', 'localStorage']) {
      try {
        const value = window[store].getItem(key);
        if (value === 'allow' || value === 'decline') return value;
      } catch { /* Storage may be disabled by the browser. */ }
    }
    return null;
  }

  function saveChoice(value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // If persistent storage is unavailable, remember the decision for this tab.
      try { sessionStorage.setItem(key, value); } catch { /* Current page only. */ }
      return;
    }
    try { sessionStorage.removeItem(key); } catch { /* Not available. */ }
  }

  function enable() {
    if (target || frame) return;
    // Campaign visits count once, using only the clean path in the separate document.
    if (pageView && !location.search) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      initialise(window);
      return;
    }
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Optional site analytics';
    frame.referrerPolicy = 'no-referrer';
    frame.src = '/assets/metrics.html';
    frame.addEventListener('load', function () {
      if (this !== frame || !this.contentWindow.gtag) return;
      initialise(this.contentWindow);
    }, {once: true});
    document.body.append(frame);
  }

  function initialise(context) {
    target = context;
    const options = {
      send_page_view: pageView, page_location: location.origin + path, page_referrer: '',
      page_title: pageView ? document.title : actions[path] || 'ShrikantAI',
      allow_google_signals: false, allow_ad_personalization_signals: false
    };
    context['ga-disable-' + id] = false;
    context.gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    context.gtag('js', new Date());
    context.gtag('config', id, options);
    const script = context.document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    context.document.head.append(script);
    for (const args of pending.splice(0)) track(...args);
  }

  function apply(choice) {
    if (choice === 'allow') return enable();
    pending.length = 0;
    if (frame) {
      frame.remove();
      frame = target = null;
      return;
    }
    if (!target) return;
    target['ga-disable-' + id] = true;
    target.gtag('consent', 'update', {analytics_storage: 'denied'});
    target = null;
    location.reload();
  }

  function track(name, params = {}) {
    if (target) target.gtag('event', name, {send_to: id, ...params});
    else if (frame && pending.length < 20) pending.push([name, params]);
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if ((!target && !frame) || !link || link.id === 'btnCall') return;
    if (link.origin === 'https://wa.me' && link.pathname === '/917066100748') {
      track('whatsapp_click');
    } else if (link.protocol === 'tel:' && link.pathname.replace(/\D/g, '') === '917066100748') {
      track('phone_click');
    } else if (link.origin === location.origin && link.pathname === '/voice-agent-demo/') {
      track('demo_click');
    }
  }, true);

  if (path === '/voice-agent-demo/') {
    for (const mode of ['sample', 'interactive']) {
      for (const phase of ['start', 'complete']) {
        document.addEventListener('aditi:' + mode + ':' + phase, () => {
          track('demo_' + phase, {demo_mode: mode});
        });
      }
    }
  }

  const notice = document.createElement('div');
  notice.className = 'sai-consent';
  notice.setAttribute('role', 'region');
  notice.setAttribute('aria-label', 'Optional analytics');
  notice.innerHTML = '<span>Allow Google Analytics cookies to measure visits and clicks? <a href="/privacy.html#analytics">Privacy</a></span>';
  const controls = document.createElement('div');
  controls.className = 'sai-consent-buttons';
  notice.append(controls);

  const settings = document.createElement('div');
  settings.className = 'sai-preferences';
  settings.setAttribute('aria-label', 'Analytics preferences');
  settings.setAttribute('role', 'region');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', 'sai-preference-options');
  const options = document.createElement('div');
  options.className = 'sai-consent-buttons';
  options.id = 'sai-preference-options';
  settings.append(toggle, options);
  footer.append(settings);

  function expand(open) {
    toggle.setAttribute('aria-expanded', String(open));
    options.hidden = !open;
  }
  toggle.onclick = () => expand(options.hidden);

  function update(choice) {
    const status = choice === 'allow' ? 'On' : choice === 'decline' ? 'Off' : 'Choose';
    toggle.textContent = 'Analytics · ' + status;
    toggle.setAttribute('aria-label', 'Analytics preferences, ' + status);
    expand(false);
    if (choice) notice.remove();
    else if (!notice.isConnected) document.querySelector('.sai-bar').after(notice);
    apply(choice);
  }

  for (const group of [controls, options]) {
    for (const value of ['decline', 'allow']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = value === 'allow' ? 'Allow' : 'Decline';
      button.onclick = () => {
        saveChoice(value);
        update(value);
        if (group === options) toggle.focus({preventScroll: true});
      };
      group.append(button);
    }
  }
  update(readChoice());
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    // A decision in another tab replaces any temporary tab-only choice.
    try { if (e.storageArea === localStorage) sessionStorage.removeItem(key); } catch {}
    update(readChoice());
  });
  window.addEventListener('pageshow', e => { if (e.persisted) update(readChoice()); });
})();
