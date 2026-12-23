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
  const pageView = marketing.includes(path) && !location.search && !document.querySelector('form:not(#demo-form)');
  let target, frame;
  const pending = [];
  function readChoice() {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function enable() {
    if (target || frame) return;
    if (pageView) {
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

  const box = document.createElement('div');
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Analytics preferences');
  box.style.cssText = 'position:static;max-width:100%;font:inherit;margin-top:8px';
  function button(label, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'margin:4px;padding:6px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;cursor:pointer';
    b.onclick = fn;
    box.append(b);
  }
  function choose(value) {
    try { localStorage.setItem(key, value); } catch { /* Current page only. */ }
    apply(value);
    render(false);
  }
  function render(expanded) {
    box.textContent = '';
    if (!expanded) return button('Analytics preferences', () => render(true));
    box.append('Allow optional website analytics? ');
    button('Allow', () => choose('allow'));
    button('Decline', () => choose('decline'));
  }
  footer.append(box);
  render(false);
  apply(readChoice());
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) apply(readChoice());
  });
  window.addEventListener('pageshow', e => { if (e.persisted) apply(readChoice()); });
})();
