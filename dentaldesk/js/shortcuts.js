import { closeModal, escapeHtml, openModal } from './utils.js';

const SHORTCUT_GROUPS = [
  {
    title: 'Global & Quick Actions',
    items: [
      { keys: ['Ctrl', 'K'], altKeys: ['⌘', 'K'], label: 'Focus patient search', route: null },
      { keys: ['N'], label: 'Add new patient', route: null },
      { keys: ['A'], label: 'Book appointment', route: null },
      { keys: ['F'], label: 'Create follow-up task', route: null },
      { keys: ['T'], label: 'Toggle light / dark theme', route: null },
      { keys: ['?'], label: 'Open or close this shortcuts guide', route: null },
      { keys: ['Esc'], label: 'Close modal, drawer, or search menu', route: null }
    ]
  },
  {
    title: 'Clinic Modules (1–9, 0)',
    items: [
      { keys: ['1'], label: 'Dashboard', route: 'dashboard' },
      { keys: ['2'], label: 'Patients', route: 'patients' },
      { keys: ['3'], label: 'Appointments', route: 'appointments' },
      { keys: ['4'], label: 'Recall Radar', route: 'recall-radar' },
      { keys: ['5'], label: 'Treatments', route: 'treatments' },
      { keys: ['6'], label: 'Prescriptions', route: 'prescriptions' },
      { keys: ['7'], label: 'Billing', route: 'billing' },
      { keys: ['8'], label: 'Follow-ups', route: 'followups' },
      { keys: ['9'], label: 'Reports & Analytics', route: 'analytics' },
      { keys: ['0'], label: 'Settings & Backup', route: 'settings' }
    ]
  }
];

const ROUTE_BY_DIGIT = {
  '1': 'dashboard',
  '2': 'patients',
  '3': 'appointments',
  '4': 'recall-radar',
  '5': 'treatments',
  '6': 'prescriptions',
  '7': 'billing',
  '8': 'followups',
  '9': 'analytics',
  '0': 'settings'
};

function isShortcutsModalOpen() {
  const backdrop = document.getElementById('modalBackdrop');
  return Boolean(backdrop && !backdrop.hidden && document.getElementById('shortcutsGuideRoot'));
}

function isAnyModalOrDrawerOpen() {
  const modal = document.getElementById('modalBackdrop');
  const drawer = document.getElementById('drawerBackdrop');
  const sheet = document.getElementById('mobileMoreSheet');
  return Boolean(
    (modal && !modal.hidden) ||
    (drawer && !drawer.hidden) ||
    (sheet && !sheet.hidden)
  );
}

function isEditableTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function renderKeyCombo(keys) {
  return keys.map((k) => `<kbd class="kbd">${escapeHtml(k)}</kbd>`).join('<span class="kbd-plus" aria-hidden="true">+</span>');
}

/**
 * Opens (or toggles closed) the Keyboard Shortcuts Help Guide modal.
 * @param {(route: string) => void} navigateTo
 */
export function toggleShortcutsHelpModal(navigateTo) {
  if (isShortcutsModalOpen()) {
    closeModal();
    return;
  }

  openModal({
    title: 'Keyboard Shortcuts',
    bodyHtml: `
      <div id="shortcutsGuideRoot" class="shortcuts-guide">
        <p class="shortcuts-intro">
          Navigate your DentalDesk modules and trigger quick actions without leaving the keyboard.
        </p>
        <div class="shortcuts-grid">
          ${SHORTCUT_GROUPS.map(
            (group) => `
            <section class="shortcuts-group">
              <h3 class="shortcuts-group-title">${escapeHtml(group.title)}</h3>
              <div class="shortcuts-list">
                ${group.items
                  .filter(item => document.body.dataset.role !== 'dentist' || !['billing','analytics','settings'].includes(item.route))
                  .map(
                    (item) => `
                  <div class="shortcut-row ${item.route ? 'shortcut-row-interactive' : ''}" ${item.route ? `data-shortcut-jump="${escapeHtml(item.route)}"` : ''}>
                    <span class="shortcut-label">${escapeHtml(item.label)}</span>
                    <span class="kbd-combo">
                      ${renderKeyCombo(item.keys)}
                      ${item.altKeys ? `<span class="kbd-or">/</span>${renderKeyCombo(item.altKeys)}` : ''}
                    </span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </section>
          `
          ).join('')}
        </div>
      </div>
    `,
    footerHtml: `
      <span class="form-hint" style="margin-right:auto;">Shortcuts pause automatically while typing in form fields.</span>
      <button type="button" class="btn btn-primary" id="shortcutsCloseActionBtn">Done</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#shortcutsCloseActionBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelectorAll('[data-shortcut-jump]').forEach((row) => {
        row.addEventListener('click', () => {
          const route = row.dataset.shortcutJump;
          closeModal();
          if (typeof navigateTo === 'function' && route) navigateTo(route);
        });
      });
    }
  });
}

/**
 * Attaches global keyboard shortcuts to the document.
 * @param {{
 *   navigateTo: (route: string) => void,
 *   focusSearch: () => void,
 *   openNewPatient: () => void,
 *   openNewAppointment: () => void,
 *   openNewFollowup: () => void,
 *   toggleTheme: () => void,
 *   closeOverlays: () => void
 * }} handlers
 */
export function registerGlobalShortcuts(handlers) {
  document.addEventListener('keydown', (e) => {
    const key = e.key;
    const lower = key.toLowerCase();
    const isMod = e.ctrlKey || e.metaKey;

    if (key === 'Escape') {
      handlers.closeOverlays();
      return;
    }

    if (isMod && lower === 'k') {
      e.preventDefault();
      handlers.closeOverlays();
      handlers.focusSearch();
      return;
    }

    if (isMod || e.altKey || isEditableTarget(e.target)) {
      return;
    }

    if (key === '?') {
      e.preventDefault();
      toggleShortcutsHelpModal(handlers.navigateTo);
      return;
    }

    if (isAnyModalOrDrawerOpen()) {
      return;
    }

    if (key === '/') {
      e.preventDefault();
      handlers.focusSearch();
      return;
    }

    if (lower === 'n') {
      e.preventDefault();
      handlers.openNewPatient();
      return;
    }

    if (lower === 'a' && typeof handlers.openNewAppointment === 'function') {
      e.preventDefault();
      handlers.openNewAppointment();
      return;
    }

    if (lower === 'f') {
      e.preventDefault();
      handlers.openNewFollowup();
      return;
    }

    if (lower === 't') {
      e.preventDefault();
      handlers.toggleTheme();
      return;
    }

    if (ROUTE_BY_DIGIT[key]) {
      e.preventDefault();
      handlers.navigateTo(ROUTE_BY_DIGIT[key]);
    }
  });
}
