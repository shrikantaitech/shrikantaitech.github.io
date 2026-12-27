// Only public pages load this module. Never import it into DentalDesk.
(() => {
  'use strict';
  const id = 'G-5RV4ZN73DK';
  const key = 'sai_analytics_consent';
  const path = location.pathname.replace(/\/index\.html$/, '/');
  const marketing = ['/sales-automation.html', '/ngo-automation.html', '/', '/services.html', '/products.html', '/about.html', '/privacy.html',
    '/dental-clinic-software-pune.html', '/whatsapp-automation-for-clinics-pune.html',
    '/voice-ai-receptionist-for-clinics.html', '/laundry-ai-automation-pune.html'];
  const actions = {
    '/consultation.html': 'Demo request',
    '/pricing.html': 'Setup pricing',
    '/voice-agent-demo/': 'Aditi voice demo',
    '/contact.html': 'Contact',
    '/card/': 'Business card'
  };
  const resource = /^\/(blog|tools)\/([a-z0-9-]+\/)?$/.test(path) &&
    document.querySelector('link[rel="canonical"]')?.href === location.origin + path;
  if (!resource && !marketing.includes(path) && !Object.hasOwn(actions, path)) return;

  const footer = document.querySelector('.sai-foot nav[aria-label="Footer Company"]');
  if (!footer || document.querySelector('[aria-label="Analytics preferences"]')) return;
  const actionPage = ['/consultation.html', '/pricing.html', '/contact.html'].includes(path);
  const pageView = resource || actionPage || (marketing.includes(path) && !document.querySelector('form:not(#demo-form)'));
  const tool = resource && document.getElementById('business-tool');
  const browserOptOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  let target, frame, enabled = false;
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
    if (pageView && !actionPage && !location.search && !tool) {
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
      page_title: actionPage ? actions[path] : pageView ? document.title : actions[path] || 'ShrikantAI',
      allow_google_signals: false, allow_ad_personalization_signals: false
    };
    context['ga-disable-' + id] = false;
    context.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    // Use Google's regional storage controls. A default is not a saved visitor decision.
    if (readChoice() === 'allow') {
      context.gtag('consent', 'default', {analytics_storage: 'granted'});
    } else {
      context.gtag('consent', 'default', {
        analytics_storage: 'denied',
        region: ['AT','BE','BG','CH','CY','CZ','DE','DK','EE','ES','FI','FR','GB','GR',
          'HR','HU','IE','IS','IT','LI','LT','LU','LV','MT','NL','NO','PL','PT','RO','SE','SI','SK']
      });
    }
    context.gtag('js', new Date());
    context.gtag('config', id, options);
    const script = context.document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    context.document.head.append(script);
    for (const args of pending.splice(0)) track(...args);
  }

  function disable() {
    pending.length = 0;
    if (target) {
      target['ga-disable-' + id] = true;
      target.gtag('consent', 'update', {analytics_storage: 'denied'});
    }
    if (frame) {
      frame.remove();
      frame = target = null;
    }
    // Clear only this site's GA4 cookies. Never clear clinic or other site storage.
    try {
      for (const name of ['_ga', '_ga_' + id.slice(2)]) {
        document.cookie = name + '=; Path=/; Max-Age=0';
        document.cookie = name + '=; Path=/; Max-Age=0; Domain=' + location.hostname;
      }
    } catch { /* Browser blocks cookies. */ }
  }

  function track(name, params = {}) {
    if (!enabled) return;
    if (target) target.gtag('event', name, {send_to: id, ...params});
    else if (frame && pending.length < 20) pending.push([name, params]);
  }
  // Count one enquiry intent per completed run, even if the draft is reopened.
  let completedMode = null;
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if ((!target && !frame) || !link || link.id === 'btnCall') return;
    if (link.origin === 'https://wa.me' && link.pathname === '/917066100748') {
      track('whatsapp_click');
      if (completedMode && link.id === 'demoEnquiry') {
        track('demo_enquiry_click', {demo_mode: completedMode});
        completedMode = null;
      }
    } else if (link.protocol === 'tel:' && link.pathname.replace(/\D/g, '') === '917066100748') {
      track('phone_click');
    } else if (link.protocol === 'mailto:' && link.pathname.toLowerCase() === 'hello.shrikantai@gmail.com') {
      track('email_click');
    } else if (link.origin === location.origin && link.pathname === '/consultation.html') {
      track('consultation_click');
    } else if (link.origin === location.origin && link.pathname === '/pricing.html') {
      track('pricing_click');
    } else if (link.origin === location.origin && link.pathname === '/voice-agent-demo/') {
      track('demo_click');
    }
  }, true);

  // Only fixed event names, never form values or draft text.
  for (const [page, event, metric] of [
    ['/contact.html', 'sai:enquiry-prepared', 'enquiry_prepared'],
    ['/consultation.html', 'sai:consultation-prepared', 'consultation_prepared'],
    ['/pricing.html', 'sai:quote-opened', 'quote_whatsapp_intent']
  ]) {
    if (path === page) document.addEventListener(event, () => track(metric));
  }

  if (tool) {
    // No calculator inputs, checklist answers or results leave the tool.
    document.addEventListener('sai:tool-complete', () => track('tool_complete', {tool_name: tool.dataset.tool}));
  }
  if (path === '/voice-agent-demo/') {
    for (const mode of ['sample', 'interactive']) {
      for (const phase of ['start', 'complete']) {
        document.addEventListener('aditi:' + mode + ':' + phase, () => {
          completedMode = enabled && phase === 'complete' ? mode : null;
          track('demo_' + phase, {demo_mode: mode});
        });
      }
    }
  }

  const settings = document.createElement('div');
  settings.className = 'sai-preferences';
  settings.setAttribute('aria-label', 'Analytics preferences');
  settings.setAttribute('role', 'region');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Google Analytics');
  settings.append(toggle);
  footer.append(settings);

  function update(choice) {
    const on = !browserOptOut && choice !== 'decline';
    toggle.textContent = 'Analytics · ' + (on ? 'On' : 'Off');
    toggle.setAttribute('aria-checked', String(on));
    toggle.disabled = browserOptOut;
    toggle.title = browserOptOut ? 'Disabled by your browser privacy settings' :
      'Turn analytics ' + (on ? 'off' : 'on');
    if (enabled === on) return;
    enabled = on;
    if (!on) {
      completedMode = null;
      disable();
    }
    else if (target) {
      // A visitor who changes their mind on this page already has a loaded tag.
      target['ga-disable-' + id] = false;
      target.gtag('consent', 'update', {analytics_storage: 'granted'});
    } else enable();
  }
  toggle.onclick = () => {
    const value = enabled ? 'decline' : 'allow';
    saveChoice(value);
    update(value);
  };
  update(readChoice());
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    // A decision in another tab replaces any temporary tab-only choice.
    try { if (e.storageArea === localStorage) sessionStorage.removeItem(key); } catch {}
    update(readChoice());
  });
  window.addEventListener('pageshow', e => { if (e.persisted) update(readChoice()); });
})();
