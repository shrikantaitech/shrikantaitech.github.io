(() => {
  const bar = document.querySelector('.sai-bar');
  const button = bar.querySelector('.sai-toggle');
  const links = bar.querySelector('nav');
  const menus = [...links.querySelectorAll('.sai-menu')];
  function collapse(except) {
    menus.forEach(menu => { if (menu !== except) menu.open = false; });
  }
  function setOpen(open) {
    if (!open) collapse();
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    links.classList.toggle('is-open', open);
  }
  menus.forEach(menu => menu.addEventListener('toggle', () => {
    if (menu.open) collapse(menu);
  }));
  button.addEventListener('click', () => setOpen(!links.classList.contains('is-open')));
  links.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const menu = menus.find(el => el.open);
    if (menu) {
      menu.open = false;
      menu.querySelector('summary').focus();
    } else if (links.classList.contains('is-open')) {
      setOpen(false);
      button.focus();
    }
  });
  for (const type of ['focusin','pointerdown']) {
    document.addEventListener(type, event => {
      if (!bar.contains(event.target)) setOpen(false);
      else collapse(event.target.closest('.sai-menu'));
    });
  }
  matchMedia('(max-width: 860px)').addEventListener('change', () => setOpen(false));
  document.querySelectorAll('[data-year]').forEach(node => { node.textContent = new Date().getFullYear(); });
})();
