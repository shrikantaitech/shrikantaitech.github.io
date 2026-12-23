(() => {
  const bar = document.querySelector('.sai-bar');
  const button = bar.querySelector('.sai-toggle');
  const links = bar.querySelector('nav');
  const mobile = matchMedia('(max-width: 860px)');
  function setOpen(open) {
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    links.classList.toggle('is-open', open);
  }
  button.addEventListener('click', () => setOpen(!links.classList.contains('is-open')));
  links.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && links.classList.contains('is-open')) {
      setOpen(false);
      button.focus();
    }
  });
  for (const type of ['focusin','pointerdown']) {
    document.addEventListener(type, event => {
      if (links.classList.contains('is-open') && !bar.contains(event.target)) setOpen(false);
    });
  }
  mobile.addEventListener('change', () => setOpen(false));
  document.querySelectorAll('[data-year]').forEach(node => { node.textContent = new Date().getFullYear(); });
})();
