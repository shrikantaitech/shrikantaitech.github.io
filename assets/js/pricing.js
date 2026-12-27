(() => {
  const get = id => document.getElementById(id);
  const form = get('quote');
  const service = get('service');
  const support = get('support');
  const business = get('business');
  const buttons = [...document.querySelectorAll('.cost-switch button')];
  const money = n => '₹' + n.toLocaleString('en-IN');
  const packages = [...document.querySelectorAll('#offers article')].map(card => ({
    card, name:card.querySelector('h3').textContent,
    fee:Number(card.dataset.fee), monthly:Number(card.dataset.monthly)
  }));
  const primaryTitle = document.title;
  const language = get('language');
  let mr, compareSupport = false;
  const t = (en, marathi) => mr ? marathi : en;

  function translate() {
    const url = new URL(location.href);
    mr = url.searchParams.get('lang') === 'mr';
    document.documentElement.lang = t('en-IN','mr');
    document.title = t(primaryTitle,'सेवा आणि दर | ShrikantAI Innovation');
    document.querySelectorAll('[data-mr]').forEach(el => {
      el.dataset.en ??= el.textContent;
      el.textContent = t(el.dataset.en,el.dataset.mr);
    });
    document.querySelectorAll('[data-mr-label]').forEach(el => {
      el.dataset.enLabel ??= el.getAttribute('aria-label');
      el.setAttribute('aria-label',t(el.dataset.enLabel,el.dataset.mrLabel));
    });
    if (mr) url.searchParams.delete('lang');
    else url.searchParams.set('lang','mr');
    language.href = url;
    language.lang = t('mr','en');
    language.querySelector('span').textContent = t('मराठी','English');
    renderCards();
    updateQuote();
  }
  function renderCards() {
    buttons.forEach((btn,i) => btn.setAttribute('aria-pressed',String(compareSupport === Boolean(i))));
    for (const {card,fee,monthly} of packages) {
      const price = card.querySelector('.amount');
      price.querySelector('strong').textContent = money(fee + (compareSupport ? monthly : 0));
      price.querySelector('span').textContent = compareSupport ? t('first month','पहिला महिना') : t('one-time setup','एकदाच');
      if (!monthly) continue;
      const line = card.querySelector('.support-cost');
      line.firstElementChild.textContent = compareSupport
        ? money(fee) + t(' setup +',' सेटअप +') : t('Optional support','ऐच्छिक सपोर्ट');
    }
  }
  function updateQuote() {
    const {fee,monthly} = packages[service.selectedIndex];
    support.parentElement.hidden = !monthly;
    if (!monthly) support.checked = false;
    const extra = support.checked ? monthly : 0;
    get('initial').textContent = money(fee);
    get('recurring').textContent = money(extra);
    form.querySelector('output').value = money(fee + extra);
  }

  packages.forEach(({card,name,monthly},i) => {
    service.add(new Option(name));
    card.querySelector('button').addEventListener('click', () => {
      service.selectedIndex = i;
      support.checked = compareSupport && !!monthly;
      updateQuote();
      form.scrollIntoView({block:'start'});
      business.focus({preventScroll:true});
    });
  });
  buttons.forEach((btn,i) => btn.addEventListener('click', () => {
    compareSupport = Boolean(i);
    support.checked = compareSupport;
    renderCards();
    updateQuote();
  }));
  service.addEventListener('change', () => {
    support.checked = compareSupport;
    updateQuote();
  });
  support.addEventListener('change', () => {
    compareSupport = support.checked;
    renderCards();
    updateQuote();
  });
  language.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(null,'',language.href);
    translate();
  });
  translate();
  window.addEventListener('pageshow',updateQuote);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const {name,fee,monthly} = packages[service.selectedIndex];
    const message = [
      t('Please quote for setup','सेटअपचे कोटेशन पाठवा'), name, business.value.trim(),
      t('One-time setup ','एकदाच सेटअप शुल्क ') + money(fee),
      support.checked ? t('Monthly support ','मासिक सपोर्ट ') + money(monthly) : t('Setup only','फक्त सेटअप'),
      t('Estimated first month ','पहिल्या महिन्याचा अंदाज ') + form.querySelector('output').value
    ].join('\n');
    document.dispatchEvent(new Event('sai:quote-opened'));
    location.href = 'https://wa.me/917066100748?text=' + encodeURIComponent(message);
  });

  const dialog = get('workflows');
  const video = dialog.querySelector('video');
  get('watch').addEventListener('click', () => {
    dialog.showModal();
    video.play().catch(() => { /* The native play control remains available. */ });
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => video.pause());
})();
