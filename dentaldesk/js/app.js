import { iconSvg } from './icons.js';
import {
  clearAllData,
  getFollowups,
  getPatients,
  getSettings,
  getState,
  initStorage,
  subscribe,
  updateSettings
} from './storage.js';
import { computeClinicMetrics } from './recall-engine.js';
import { closeDrawer, closeModal, debounce, escapeHtml, fuzzySearchPatients, showToast } from './utils.js';
import { renderDashboardView } from './dashboard.js';
import { openPatientFormModal, openPatientProfileDrawer, renderPatientsView } from './patients.js';
import { renderRecallQueueView } from './recall-queue.js';
import { openFollowupFormModal, renderFollowupsView } from './followups.js';
import { renderCalendarView } from './calendar.js';
import { renderCampaignsView } from './campaigns.js';
import { renderAnalyticsView } from './analytics.js';
import { renderSettingsView } from './settings.js';
import { registerGlobalShortcuts, toggleShortcutsHelpModal } from './shortcuts.js';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Clinic recall overview', icon: 'dashboard' },
  { id: 'patients', label: 'Patients', subtitle: 'Directory & clinical profiles', icon: 'patients' },
  { id: 'recall-queue', label: 'Recall Queue', subtitle: 'Prioritized recall outreach', icon: 'radar' },
  { id: 'followups', label: 'Follow-ups', subtitle: 'Task schedule & overdue calls', icon: 'followups' },
  { id: 'calendar', label: 'Calendar', subtitle: 'Recalls, follow-ups & reminders', icon: 'calendar' },
  { id: 'campaigns', label: 'Recall Campaigns', subtitle: 'Segments & WhatsApp generator', icon: 'campaigns' },
  { id: 'analytics', label: 'Analytics', subtitle: 'Trends & conversion rates', icon: 'analytics' },
  { id: 'settings', label: 'Settings', subtitle: 'Clinic config & local backup', icon: 'settings' }
];

const MOBILE_PRIMARY_IDS = ['dashboard', 'recall-queue', 'patients', 'followups'];

let currentRoute = 'dashboard';
let demoBannerDismissed = false;

function getRouteFromHash() {
  const hash = window.location.hash.replace(/^#/, '').trim();
  return NAV_ITEMS.some((n) => n.id === hash) ? hash : 'dashboard';
}

function applyTheme(theme) {
  const appEl = document.getElementById('app');
  const next = theme === 'dark' ? 'dark' : 'light';
  if (appEl) appEl.setAttribute('data-theme', next);
  document.documentElement.setAttribute('data-theme', next);

  const toggleBtn = document.getElementById('themeToggleBtn');
  if (toggleBtn) {
    toggleBtn.innerHTML = iconSvg(next === 'dark' ? 'sun' : 'moon', 18);
    toggleBtn.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  }
}

function renderNavigation() {
  const patients = getPatients();
  const followups = getFollowups();
  const metrics = computeClinicMetrics(patients, followups);

  const badgeCounts = {
    patients: metrics.totalPatients,
    'recall-queue': metrics.dueForRecall + metrics.contacted,
    followups: metrics.pendingFollowups
  };

  const sidebarNav = document.getElementById('sidebarNav');
  if (sidebarNav) {
    sidebarNav.innerHTML = NAV_ITEMS.map((item) => {
      const count = badgeCounts[item.id];
      return `
        <button
          type="button"
          class="nav-item ${currentRoute === item.id ? 'active' : ''}"
          data-route="${item.id}"
          title="${escapeHtml(item.label)}"
        >
          <span class="nav-item-main">
            <span class="nav-icon">${iconSvg(item.icon, 18)}</span>
            <span class="nav-label">${escapeHtml(item.label)}</span>
          </span>
          ${count !== undefined ? `<span class="nav-count">${count}</span>` : ''}
        </button>
      `;
    }).join('');

    sidebarNav.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeMobileDrawer();
        navigateTo(btn.dataset.route);
      });
    });
  }

  // Mobile Bottom Bar (4 core tabs + More)
  const bottomNav = document.getElementById('mobileBottomNav');
  if (bottomNav) {
    const isMoreActive = !MOBILE_PRIMARY_IDS.includes(currentRoute);
    bottomNav.innerHTML = `
      ${MOBILE_PRIMARY_IDS.map((id) => {
        const item = NAV_ITEMS.find((n) => n.id === id);
        return `
          <button type="button" class="mobile-nav-btn ${currentRoute === id ? 'active' : ''}" data-mroute="${id}">
            ${iconSvg(item.icon, 20)}
            <span>${id === 'recall-queue' ? 'Queue' : escapeHtml(item.label)}</span>
          </button>
        `;
      }).join('')}
      <button type="button" class="mobile-nav-btn ${isMoreActive ? 'active' : ''}" id="mobileMoreTriggerBtn">
        ${iconSvg('moreGrid', 20)}
        <span>More</span>
      </button>
    `;

    bottomNav.querySelectorAll('[data-mroute]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.mroute));
    });
    bottomNav.querySelector('#mobileMoreTriggerBtn')?.addEventListener('click', openMobileMoreSheet);
  }

  // Mobile "More" Sheet Links
  const moreLinks = document.getElementById('mobileMoreLinks');
  if (moreLinks) {
    const secondaryItems = NAV_ITEMS.filter((n) => !MOBILE_PRIMARY_IDS.includes(n.id));
    moreLinks.innerHTML = secondaryItems
      .map(
        (item) => `
      <button type="button" class="sheet-link-btn ${currentRoute === item.id ? 'active' : ''}" data-sheet-route="${item.id}">
        ${iconSvg(item.icon, 18)}
        <span>${escapeHtml(item.label)}</span>
      </button>
    `
      )
      .join('');

    moreLinks.querySelectorAll('[data-sheet-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeMobileMoreSheet();
        navigateTo(btn.dataset.sheetRoute);
      });
    });
  }
}

function updateTopbarAndNotice() {
  const settings = getSettings();
  const state = getState();
  const navItem = NAV_ITEMS.find((n) => n.id === currentRoute) || NAV_ITEMS[0];

  const titleEl = document.getElementById('topbarTitle');
  const subEl = document.getElementById('topbarBreadcrumb');
  const clinicNameEl = document.getElementById('sidebarClinicName');
  const noticeBar = document.getElementById('workspaceNoticeBar');

  if (titleEl) titleEl.textContent = navItem.label;
  if (subEl) subEl.textContent = navItem.subtitle;
  if (clinicNameEl) clinicNameEl.textContent = settings.clinicName || 'ShrikantAI Dental Clinic';

  const hasDemoPatients = state.patients.some((p) => p.isDemo);
  if (noticeBar) {
    if (hasDemoPatients && !demoBannerDismissed) {
      noticeBar.hidden = false;
      noticeBar.innerHTML = `
        <span><strong>Demo Dataset Active:</strong> Showing sample fictional patients alongside any records you add. All changes stay saved in your browser.</span>
        <div class="workspace-notice-actions">
          <button type="button" class="btn btn-sm btn-secondary" id="noticeStartCleanBtn">Start Clean (Empty)</button>
          <button type="button" class="btn btn-sm btn-ghost" id="noticeDismissBtn">Dismiss</button>
        </div>
      `;
      noticeBar.querySelector('#noticeDismissBtn')?.addEventListener('click', () => {
        demoBannerDismissed = true;
        noticeBar.hidden = true;
      });
      noticeBar.querySelector('#noticeStartCleanBtn')?.addEventListener('click', () => {
        clearAllData();
        showToast('Cleared demo records. Ready for real clinic patients.', 'info');
        refreshAll();
      });
    } else {
      noticeBar.hidden = true;
    }
  }
}

function renderActiveRoute() {
  const main = document.getElementById('mainContent');
  if (!main) return;

  switch (currentRoute) {
    case 'dashboard':
      renderDashboardView(main, navigateTo);
      break;
    case 'patients':
      renderPatientsView(main);
      break;
    case 'recall-queue':
      renderRecallQueueView(main);
      break;
    case 'followups':
      renderFollowupsView(main);
      break;
    case 'calendar':
      renderCalendarView(main);
      break;
    case 'campaigns':
      renderCampaignsView(main);
      break;
    case 'analytics':
      renderAnalyticsView(main);
      break;
    case 'settings':
      renderSettingsView(main, {
        applyTheme,
        refreshShell: refreshAll
      });
      break;
    default:
      renderDashboardView(main, navigateTo);
  }
}

function refreshAll() {
  renderNavigation();
  updateTopbarAndNotice();
  renderActiveRoute();
}

export function navigateTo(route) {
  if (!NAV_ITEMS.some((n) => n.id === route)) route = 'dashboard';
  currentRoute = route;
  if (window.location.hash !== `#${route}`) {
    history.replaceState(null, '', `#${route}`);
  }
  refreshAll();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function openMobileDrawer() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const btn = document.getElementById('mobileDrawerBtn');
  if (sidebar) sidebar.classList.add('drawer-open');
  if (backdrop) backdrop.hidden = false;
  if (btn) btn.setAttribute('aria-expanded', 'true');
}

function closeMobileDrawer() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const btn = document.getElementById('mobileDrawerBtn');
  if (sidebar) sidebar.classList.remove('drawer-open');
  if (backdrop) backdrop.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function openMobileMoreSheet() {
  const sheet = document.getElementById('mobileMoreSheet');
  if (sheet) sheet.hidden = false;
}

function closeMobileMoreSheet() {
  const sheet = document.getElementById('mobileMoreSheet');
  if (sheet) sheet.hidden = true;
}

function setupStaticIconsAndEvents() {
  const collapseBtn = document.getElementById('sidebarCollapseBtn');
  if (collapseBtn) {
    collapseBtn.innerHTML = iconSvg('panelLeft', 18);
    collapseBtn.addEventListener('click', () => {
      document.getElementById('app')?.classList.toggle('sidebar-collapsed');
    });
  }

  // Allow clicking brand logo when collapsed to expand or go home
  document.querySelector('.brand-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    const appEl = document.getElementById('app');
    if (appEl?.classList.contains('sidebar-collapsed')) {
      appEl.classList.remove('sidebar-collapsed');
    }
    navigateTo('dashboard');
  });

  const drawerBtn = document.getElementById('mobileDrawerBtn');
  if (drawerBtn) {
    drawerBtn.innerHTML = iconSvg('menu', 20);
    drawerBtn.addEventListener('click', openMobileDrawer);
  }

  document.getElementById('sidebarBackdrop')?.addEventListener('click', closeMobileDrawer);

  const searchIcon = document.getElementById('globalSearchIcon');
  if (searchIcon) searchIcon.innerHTML = iconSvg('search', 16);

  const addIcon = document.getElementById('topbarAddIcon');
  if (addIcon) addIcon.innerHTML = iconSvg('plus', 16);

  document.getElementById('topbarAddPatientBtn')?.addEventListener('click', () => {
    openPatientFormModal(null, refreshAll);
  });

  const shortcutsBtn = document.getElementById('shortcutsHelpBtn');
  if (shortcutsBtn) {
    shortcutsBtn.innerHTML = iconSvg('keyboard', 18);
    shortcutsBtn.addEventListener('click', () => toggleShortcutsHelpModal(navigateTo));
  }

  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    const next = getSettings().theme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
    applyTheme(next);
    renderActiveRoute();
  });

  const modalCloseBtn = document.getElementById('modalCloseBtn');
  if (modalCloseBtn) {
    modalCloseBtn.innerHTML = iconSvg('close', 18);
    modalCloseBtn.addEventListener('click', closeModal);
  }
  document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  const drawerCloseBtn = document.getElementById('drawerCloseBtn');
  if (drawerCloseBtn) {
    drawerCloseBtn.innerHTML = iconSvg('close', 18);
    drawerCloseBtn.addEventListener('click', closeDrawer);
  }
  document.getElementById('drawerBackdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeDrawer();
  });

  const closeMoreBtn = document.getElementById('closeMobileMoreBtn');
  if (closeMoreBtn) {
    closeMoreBtn.innerHTML = iconSvg('close', 18);
    closeMoreBtn.addEventListener('click', closeMobileMoreSheet);
  }
  document.getElementById('mobileMoreSheet')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeMobileMoreSheet();
  });

  // Global Patient Quick Search (with fuzzy typo-tolerant matching)
  const globalInput = document.getElementById('globalSearchInput');
  const popover = document.getElementById('globalSearchResults');
  if (globalInput && popover) {
    let activeResultIndex = -1;

    const highlightActiveResult = () => {
      const items = popover.querySelectorAll('[data-gs-patient]');
      items.forEach((el, idx) => {
        el.classList.toggle('is-active', idx === activeResultIndex);
      });
    };

    const runSearch = () => {
      const raw = globalInput.value.trim();
      if (!raw) {
        popover.hidden = true;
        popover.innerHTML = '';
        activeResultIndex = -1;
        return;
      }

      const matches = fuzzySearchPatients(getPatients(), raw, 7);
      activeResultIndex = matches.length ? 0 : -1;

      popover.hidden = false;
      popover.innerHTML = matches.length
        ? matches
            .map(
              ({ patient: p, score }, idx) => `
            <button type="button" class="search-result-item ${idx === 0 ? 'is-active' : ''}" data-gs-patient="${escapeHtml(p.id)}" role="option">
              <div>
                <div style="font-weight:600; font-size:14px;">${escapeHtml(p.fullName)}</div>
                <div class="meta-inline">
                  <span class="mono">${escapeHtml(p.id)}</span>
                  <span class="meta-sep">·</span>
                  <span>${escapeHtml(p.treatmentType)}</span>
                  ${score < 78 ? '<span class="meta-sep">·</span><span>Closest match</span>' : ''}
                </div>
              </div>
              <span class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.mobile)}</span>
            </button>
          `
            )
            .join('')
        : `<div style="padding:12px 14px; font-size:13px; color:var(--text-muted);">No matching patients found.</div>`;

      popover.querySelectorAll('[data-gs-patient]').forEach((btn) => {
        btn.addEventListener('click', () => {
          popover.hidden = true;
          globalInput.value = '';
          activeResultIndex = -1;
          openPatientProfileDrawer(btn.dataset.gsPatient, refreshAll);
        });
      });
    };

    globalInput.addEventListener('input', runSearch);
    globalInput.addEventListener('focus', runSearch);
    globalInput.addEventListener('keydown', (e) => {
      if (popover.hidden) return;
      const items = Array.from(popover.querySelectorAll('[data-gs-patient]'));
      if (!items.length) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeResultIndex = (activeResultIndex + 1) % items.length;
        highlightActiveResult();
        items[activeResultIndex]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeResultIndex = (activeResultIndex - 1 + items.length) % items.length;
        highlightActiveResult();
        items[activeResultIndex]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && activeResultIndex >= 0 && items[activeResultIndex]) {
        e.preventDefault();
        items[activeResultIndex].click();
      }
    });

    document.addEventListener('click', (e) => {
      if (!popover.contains(e.target) && e.target !== globalInput) {
        popover.hidden = true;
      }
    });
  }

  // Global Keyboard Shortcuts & Help Overlay (?)
  registerGlobalShortcuts({
    navigateTo,
    focusSearch: () => {
      if (globalInput && globalInput.offsetParent !== null) {
        globalInput.focus();
        globalInput.select();
      } else {
        navigateTo('patients');
        requestAnimationFrame(() => {
          const patSearch = document.getElementById('patSearchInput');
          if (patSearch) patSearch.focus();
        });
      }
    },
    openNewPatient: () => openPatientFormModal(null, refreshAll),
    openNewFollowup: () => openFollowupFormModal(null, refreshAll),
    toggleTheme: () => {
      const next = getSettings().theme === 'dark' ? 'light' : 'dark';
      updateSettings({ theme: next });
      applyTheme(next);
      renderActiveRoute();
      showToast(`Switched to ${next} theme.`, 'info');
    },
    closeOverlays: () => {
      closeModal();
      closeDrawer();
      closeMobileMoreSheet();
      closeMobileDrawer();
      if (popover) popover.hidden = true;
    }
  });

  // Resize listener to keep Canvas charts crisp across viewport changes
  window.addEventListener(
    'resize',
    debounce(() => {
      if (currentRoute === 'dashboard' || currentRoute === 'analytics') {
        renderActiveRoute();
      }
    }, 180)
  );

  window.addEventListener('hashchange', () => {
    const nextRoute = getRouteFromHash();
    if (nextRoute !== currentRoute) {
      currentRoute = nextRoute;
      refreshAll();
    }
  });
}

function registerOfflineWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignore registration errors in restricted previews
      });
    });
  }
}

function bootstrap() {
  initStorage();
  currentRoute = getRouteFromHash();
  applyTheme(getSettings().theme || 'light');
  setupStaticIconsAndEvents();

  subscribe(() => {
    renderNavigation();
    updateTopbarAndNotice();
  });

  refreshAll();
  registerOfflineWorker();
}

bootstrap();
