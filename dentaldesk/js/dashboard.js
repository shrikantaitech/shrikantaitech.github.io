import { clinicDay, bindClinicDay } from './clinic-day.js';
import { drawDonutChart, drawGroupedBarChart, drawRecallPerformanceChart } from './charts.js';
import { iconSvg } from './icons.js';
import { computeClinicMetrics, evaluatePatientRecall, renderRecallStatusLabel } from './recall-engine.js';
import {
  getAppointments,
  getFollowups,
  getInvoices,
  getPatients,
  toggleFollowupCompleted
} from './storage.js';
import {
  addDays,
  escapeHtml,
  formatCurrency,
  formatDate,
  parseLocalDate,
  showToast,
  todayISO
} from './utils.js';
import { computeMonthlyRecallSeries } from './analytics.js';
import {
  openPatientProfileDrawer,
  openWhatsAppModalForPatient,
  setPatientsFilterPatch
} from './patients.js';
import { openAppointmentFormModal, setAppointmentsFilterPatch } from './appointments.js';
import { openInvoiceFormModal } from './billing.js';
import { setRecallQueueTab } from './recall-queue.js';
import { openFollowupFormModal, setFollowupsTab } from './followups.js';
import { mountAditiInbox } from './aditi-inbox.js';

const TIME_RANGES = [
  { key: 'all', label: 'All Time' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 90 Days' },
  { key: 'ytd', label: 'Year to Date' }
];

const dashState = {
  timeRange: 'all', // all | 30d | 90d | ytd
  selectedDate: todayISO()
};

function getTimeRangeWindow(rangeKey, today) {
  if (rangeKey === '30d') {
    return { key: '30d', label: 'Last 30 Days', start: addDays(today, -29), end: today };
  }
  if (rangeKey === '90d') {
    return { key: '90d', label: 'Last 90 Days', start: addDays(today, -89), end: today };
  }
  if (rangeKey === 'ytd') {
    return { key: 'ytd', label: 'Year to Date', start: `${today.slice(0, 4)}-01-01`, end: today };
  }
  return { key: 'all', label: 'All Time', start: null, end: null };
}

function inDateWindow(iso, start, end) {
  if (!iso) return false;
  if (start && iso < start) return false;
  if (end && iso > end) return false;
  return true;
}

function filterDashboardRecords(patients, followups, appointments, invoices, windowInfo) {
  if (!windowInfo.start) {
    return {
      filteredPatients: patients,
      filteredFollowups: followups,
      filteredAppointments: appointments,
      filteredInvoices: invoices
    };
  }
  const { start, end } = windowInfo;

  const filteredPatients = patients.filter(
    (p) =>
      inDateWindow(p.nextRecallDate, start, end) ||
      inDateWindow(p.lastCompletedAt, start, end) ||
      inDateWindow(p.lastContactedAt, start, end) ||
      inDateWindow(p.registrationDate, start, end) ||
      (p.recallHistory || []).some((h) => inDateWindow(h.date, start, end))
  );

  const filteredFollowups = followups.filter(
    (f) => inDateWindow(f.dueDate, start, end) || inDateWindow(f.completedAt, start, end)
  );

  const filteredAppointments = appointments.filter((a) => inDateWindow(a.date, start, end));
  const filteredInvoices = invoices.filter((inv) => inDateWindow(inv.date, start, end));

  return { filteredPatients, filteredFollowups, filteredAppointments, filteredInvoices };
}

function computeDashboardActivitySeries(patients, rangeKey, today) {
  if (rangeKey === '30d') {
    const buckets = [];
    for (let i = 0; i < 6; i++) {
      const bStart = addDays(today, -29 + i * 5);
      const bEnd = i === 5 ? today : addDays(bStart, 4);
      const dt = parseLocalDate(bStart);
      const label = dt ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : bStart;
      buckets.push({ start: bStart, end: bEnd, label, contacted: 0, completed: 0 });
    }
    for (const p of patients) {
      for (const h of p.recallHistory || []) {
        const b = buckets.find((bk) => h.date >= bk.start && h.date <= bk.end);
        if (!b) continue;
        if (h.action === 'Contacted') b.contacted++;
        if (h.action === 'Completed') b.completed++;
      }
    }
    return {
      title: 'Recall Activity (Last 30 Days)',
      subtitle: '5-day outreach contacts logged vs completed recall visits',
      series: buckets
    };
  }

  if (rangeKey === '90d' || rangeKey === 'ytd') {
    const base = parseLocalDate(today);
    const months = [];
    const startMonth = rangeKey === 'ytd' ? 0 : base.getMonth() - 2;
    const endMonth = base.getMonth();

    for (let mIdx = startMonth; mIdx <= endMonth; mIdx++) {
      const d = new Date(base.getFullYear(), mIdx, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      months.push({ key, label, contacted: 0, completed: 0 });
    }
    const map = new Map(months.map((m) => [m.key, m]));
    for (const p of patients) {
      for (const h of p.recallHistory || []) {
        const k = (h.date || '').slice(0, 7);
        const b = map.get(k);
        if (!b) continue;
        if (h.action === 'Contacted') b.contacted++;
        if (h.action === 'Completed') b.completed++;
      }
    }
    return {
      title: rangeKey === '90d' ? 'Recall Activity (Last 90 Days)' : 'Recall Activity (Year to Date)',
      subtitle: 'Monthly outreach contacts logged vs completed recall visits',
      series: months
    };
  }

  const days = [];
  for (let offset = -6; offset <= 0; offset++) {
    const iso = addDays(today, offset);
    const dt = parseLocalDate(iso);
    const label = offset === 0 ? 'Today' : dt.toLocaleDateString('en-US', { weekday: 'short' });
    days.push({ iso, label, contacted: 0, completed: 0 });
  }
  const map = new Map(days.map((d) => [d.iso, d]));
  for (const p of patients) {
    for (const h of p.recallHistory || []) {
      const bucket = map.get(h.date);
      if (!bucket) continue;
      if (h.action === 'Contacted') bucket.contacted++;
      if (h.action === 'Completed') bucket.completed++;
    }
  }
  return {
    title: 'Recall Activity (Last 7 Days)',
    subtitle: 'Daily outreach contacts logged vs completed recall visits',
    series: days
  };
}

function computeDashboardTrendSeries(patients, rangeKey, today) {
  if (rangeKey === '30d') {
    const buckets = [];
    for (let i = 0; i < 5; i++) {
      const bStart = addDays(today, -29 + i * 6);
      const bEnd = i === 4 ? today : addDays(bStart, 5);
      const dt = parseLocalDate(bStart);
      const label = dt ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : bStart;
      buckets.push({ start: bStart, end: bEnd, label, scheduled: 0, completed: 0 });
    }
    for (const p of patients) {
      if (p.nextRecallDate) {
        const b = buckets.find((bk) => p.nextRecallDate >= bk.start && p.nextRecallDate <= bk.end);
        if (b) b.scheduled++;
      }
      if (p.lastCompletedAt) {
        const cb = buckets.find((bk) => p.lastCompletedAt >= bk.start && p.lastCompletedAt <= bk.end);
        if (cb) cb.completed++;
      }
    }
    return {
      title: '30-Day Recall Trend',
      subtitle: 'Scheduled recalls vs completed visits across 6-day intervals',
      series: buckets
    };
  }

  if (rangeKey === '90d' || rangeKey === 'ytd') {
    const base = parseLocalDate(today);
    const months = [];
    const startMonth = rangeKey === 'ytd' ? 0 : base.getMonth() - 2;
    const endMonth = base.getMonth();

    for (let mIdx = startMonth; mIdx <= endMonth; mIdx++) {
      const d = new Date(base.getFullYear(), mIdx, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      months.push({ key, label, scheduled: 0, completed: 0 });
    }
    const byKey = new Map(months.map((m) => [m.key, m]));
    for (const p of patients) {
      if (p.nextRecallDate) {
        const k = p.nextRecallDate.slice(0, 7);
        if (byKey.has(k)) byKey.get(k).scheduled++;
      }
      if (p.lastCompletedAt) {
        const ck = p.lastCompletedAt.slice(0, 7);
        if (byKey.has(ck)) byKey.get(ck).completed++;
      }
    }
    return {
      title: rangeKey === '90d' ? 'Quarterly Recall Trend (Last 90 Days)' : 'Year-to-Date Monthly Recall Trend',
      subtitle: `Scheduled recalls vs completed visits (${rangeKey === '90d' ? 'last 3 months' : 'Jan to present'})`,
      series: months
    };
  }

  return {
    title: 'Monthly Patient Recall Trend',
    subtitle: 'Scheduled recalls vs completed visits across the 6-month window',
    series: computeMonthlyRecallSeries(patients)
  };
}

/**
 * Computes chronological recall conversion rate (%) buckets adapted to the selected Time Range.
 * Counts distinct patients with due recalls, outreach contacts, or completions in each bucket.
 * @param {Array<Record<string, any>>} patients
 * @param {string} rangeKey
 * @param {string} [today]
 */
export function computeRecallPerformanceSeries(patients, rangeKey, today = todayISO()) {
  const buckets = [];

  if (rangeKey === '30d') {
    for (let i = 0; i < 6; i++) {
      const bStart = addDays(today, -29 + i * 5);
      const bEnd = i === 5 ? today : addDays(bStart, 4);
      const dt = parseLocalDate(bStart);
      const label = dt ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : bStart;
      buckets.push({ start: bStart, end: bEnd, label, actionableIds: new Set(), completedIds: new Set() });
    }
  } else if (rangeKey === '90d') {
    for (let i = 0; i < 6; i++) {
      const bStart = addDays(today, -89 + i * 15);
      const bEnd = i === 5 ? today : addDays(bStart, 14);
      const dt = parseLocalDate(bStart);
      const label = dt ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : bStart;
      buckets.push({ start: bStart, end: bEnd, label, actionableIds: new Set(), completedIds: new Set() });
    }
  } else if (rangeKey === 'ytd') {
    const base = parseLocalDate(today);
    const endMonth = base.getMonth();
    for (let mIdx = 0; mIdx <= endMonth; mIdx++) {
      const first = new Date(base.getFullYear(), mIdx, 1);
      const last = new Date(base.getFullYear(), mIdx + 1, 0);
      const bStart = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-01`;
      const bEnd = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
      const label = first.toLocaleDateString('en-US', { month: 'short' });
      buckets.push({ start: bStart, end: bEnd, label, actionableIds: new Set(), completedIds: new Set() });
    }
  } else {
    const base = parseLocalDate(today);
    for (let offset = -4; offset <= 1; offset++) {
      const first = new Date(base.getFullYear(), base.getMonth() + offset, 1);
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
      const bStart = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-01`;
      const bEnd = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
      const label = first.toLocaleDateString('en-US', { month: 'short' });
      buckets.push({ start: bStart, end: bEnd, label, actionableIds: new Set(), completedIds: new Set() });
    }
  }

  for (const p of patients) {
    const pid = p.id;
    if (!pid) continue;

    if (p.nextRecallDate) {
      const dueBucket = buckets.find((b) => p.nextRecallDate >= b.start && p.nextRecallDate <= b.end);
      if (dueBucket && p.nextRecallDate <= today) {
        dueBucket.actionableIds.add(pid);
      }
    }

    if (p.lastContactedAt) {
      const cBucket = buckets.find((b) => p.lastContactedAt >= b.start && p.lastContactedAt <= b.end);
      if (cBucket) cBucket.actionableIds.add(pid);
    }

    if (p.lastCompletedAt) {
      const compBucket = buckets.find((b) => p.lastCompletedAt >= b.start && p.lastCompletedAt <= b.end);
      if (compBucket) {
        compBucket.actionableIds.add(pid);
        compBucket.completedIds.add(pid);
      }
    }

    for (const h of p.recallHistory || []) {
      const hb = buckets.find((b) => h.date >= b.start && h.date <= b.end);
      if (!hb) continue;
      if (h.action === 'Contacted' || h.action === 'Completed') {
        hb.actionableIds.add(pid);
      }
      if (h.action === 'Completed') {
        hb.completedIds.add(pid);
      }
    }
  }

  const points = buckets.map((b) => {
    const actionable = b.actionableIds.size;
    const completed = b.completedIds.size;
    const conversionRate = actionable > 0 ? Math.round((completed / actionable) * 100) : 0;
    return { label: b.label, actionable, completed, conversionRate };
  });

  const subtitleByRange = {
    '30d': '5-day follow-up conversion rate (%) across the last 30 days',
    '90d': '15-day follow-up conversion rate (%) across the last 90 days',
    ytd: 'Monthly follow-up conversion rate (%) year to date',
    all: 'Monthly follow-up conversion rate (%) across the 6-month recall window'
  };

  return {
    subtitle: subtitleByRange[rangeKey] || subtitleByRange.all,
    points
  };
}

/**
 * Renders the DentalDesk 2.0 Clinic Operating Dashboard.
 * @param {HTMLElement} container
 * @param {(route: string) => void} navigate
 */
export function renderDashboardView(container, navigate) {
  const today = todayISO();
  const focusDate = dashState.selectedDate || today;
  const allPatients = getPatients();
  const allFollowups = getFollowups();
  const allAppointments = getAppointments();
  const allInvoices = getInvoices();

  const windowInfo = getTimeRangeWindow(dashState.timeRange, today);
  const { filteredPatients, filteredFollowups, filteredAppointments, filteredInvoices } = filterDashboardRecords(
    allPatients,
    allFollowups,
    allAppointments,
    allInvoices,
    windowInfo
  );
  const metrics = computeClinicMetrics(filteredPatients, filteredFollowups, today);

  const dayAppointments = allAppointments
    .filter((a) => a.date === focusDate)
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  const completedAppts = filteredAppointments.filter((a) => a.status === 'Completed').length;
  const cancelledOrNoShow = filteredAppointments.filter(
    (a) => a.status === 'Cancelled' || a.status === 'No-show'
  ).length;

  const pendingPayments = filteredInvoices.reduce((sum, inv) => sum + Math.max(0, Number(inv.balance) || 0), 0);
  const unpaidInvoiceCount = filteredInvoices.filter((inv) => (Number(inv.balance) || 0) > 0).length;

  const activityCfg = computeDashboardActivitySeries(filteredPatients, dashState.timeRange, today);
  const trendCfg = computeDashboardTrendSeries(filteredPatients, dashState.timeRange, today);
  const perfCfg = computeRecallPerformanceSeries(allPatients, dashState.timeRange, today);

  const recentPatients = [...allPatients]
    .map((p) => ({ ...p, eval: evaluatePatientRecall(p, today) }))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 5);

  const isFiltered = dashState.timeRange !== 'all';
  const rangeSummaryText = isFiltered
    ? `${formatDate(windowInfo.start)} – ${formatDate(windowInfo.end)} · ${filteredPatients.length} of ${allPatients.length} patients`
    : `${allPatients.length} patients · ${allAppointments.length} bookings · ${allInvoices.length} invoices`;

  container.innerHTML = `
    ${clinicDay({ today, focusDate, patients: allPatients, followups: allFollowups,
      appointments: allAppointments, visits: dayAppointments, invoices: allInvoices, queue: dashState.queue })}
    <div id="ddInbox"></div>
    <div class="toolbar dd-reports">
      <div>
        <h2>Clinic performance</h2>
        <p class="card-subtitle">${escapeHtml(rangeSummaryText)}</p>
      </div>
        <div class="segmented-tabs" role="tablist" aria-label="Dashboard time range filter">
          ${TIME_RANGES.map(
            (r) => `
            <button
              type="button"
              class="seg-tab ${dashState.timeRange === r.key ? 'active' : ''}"
              data-dash-range="${r.key}"
              role="tab"
              aria-selected="${dashState.timeRange === r.key ? 'true' : 'false'}"
            >
              ${escapeHtml(r.label)}
            </button>
          `
          ).join('')}
        </div>
    </div>
    <div class="kpi-grid">
      <button type="button" class="kpi-card kpi-tone-accent" data-dash-jump="analytics">
        <div class="kpi-label"><span>Recall Conversion Rate</span></div>
        <div class="kpi-value">${metrics.conversionRate}%</div>
        <div class="kpi-meta">${metrics.completed} completed recall visits</div>
      </button>

      <button type="button" class="kpi-card ${pendingPayments > 0 ? 'kpi-tone-danger' : ''}" data-dash-jump="billing">
        <div class="kpi-label"><span>Outstanding balances</span></div>
        <div class="kpi-value">${escapeHtml(formatCurrency(pendingPayments))}</div>
        <div class="kpi-meta">${unpaidInvoiceCount} ${unpaidInvoiceCount === 1 ? 'invoice' : 'invoices'} with balance due</div>
      </button>

      <button type="button" class="kpi-card" data-dash-jump="appointments-all">
        <div class="kpi-label"><span>Completed visits</span></div>
        <div class="kpi-value">${completedAppts}</div>
        <div class="kpi-meta">${cancelledOrNoShow} cancelled or no-show${isFiltered ? ' in range' : ''}</div>
      </button>

      <button type="button" class="kpi-card" data-dash-jump="followups-today">
        <div class="kpi-label"><span>Pending Follow-ups</span></div>
        <div class="kpi-value">${metrics.pendingFollowups}</div>
        <div class="kpi-meta">${metrics.overdueFollowups} overdue tasks</div>
      </button>
    </div>

    <!-- Recall Performance (Chart.js) -->
    <div class="card" style="margin-bottom:22px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Recall Performance</h3>
          <p class="card-subtitle">${escapeHtml(perfCfg.subtitle)}</p>
        </div>
        <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
          <div style="text-align:right;">
            <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); font-weight:600;">Period Conversion</div>
            <div class="mono" style="font-size:18px; font-weight:700; color:var(--accent-text);">${metrics.conversionRate}% <span style="font-size:12px; font-weight:500; color:var(--text-muted);">(${metrics.completed}/${metrics.dueForRecall + metrics.contacted + metrics.completed})</span></div>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="dashPerfRadarBtn">${iconSvg('radar', 14)}<span>Recall Queue</span></button>
        </div>
      </div>
      <div class="chart-canvas-wrap chart-canvas-wrap-tall">
        <canvas id="dashRecallPerfChart" aria-label="Recall Performance conversion rate chart"></canvas>
      </div>
    </div>

    <!-- Charts Row -->
    <div class="dashboard-charts-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(activityCfg.title)}</h3>
            <p class="card-subtitle">${escapeHtml(activityCfg.subtitle)}</p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="dashActivityChart"></canvas>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Recall Status Distribution</h3>
            <p class="card-subtitle">${isFiltered ? `Filtered cohort (${escapeHtml(windowInfo.label)})` : 'Live status breakdown across all patients'}</p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="dashStatusDonut"></canvas>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom:22px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">${escapeHtml(trendCfg.title)}</h3>
          <p class="card-subtitle">${escapeHtml(trendCfg.subtitle)}</p>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" id="dashViewAnalyticsBtn">Reports & Analytics</button>
      </div>
      <div class="chart-canvas-wrap">
        <canvas id="dashMonthlyChart"></canvas>
      </div>
    </div>

    <div>
      <!-- Recently Added Patients -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Recently Added Patients</h3>
            <p class="card-subtitle">Latest clinic registrations</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="dashAllPatientsBtn">Directory</button>
        </div>
        ${
          recentPatients.length
            ? `<div class="list-stack">
                ${recentPatients
                  .map(
                    (p) => `
                  <div class="list-row">
                    <div style="min-width:0;">
                      <button type="button" class="btn-ghost" data-dash-pat="${escapeHtml(p.id)}" style="border:none; padding:0; font-weight:600; font-size:14px; background:transparent; text-align:left;">
                        ${escapeHtml(p.fullName)}
                      </button>
                      <div class="list-row-sub">${escapeHtml(p.treatmentType)} · <span class="mono">${escapeHtml(formatDate(p.nextRecallDate))}</span></div>
                    </div>
                    ${renderRecallStatusLabel(p.eval.status)}
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No patients added yet.</p>`
        }
      </div>
    </div>
  `;

  const rerender = () => renderDashboardView(container, navigate);
  bindClinicDay(container, dashState, rerender);
  mountAditiInbox(container.querySelector('#ddInbox'));

  container.querySelectorAll('[data-dash-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dashState.timeRange = btn.dataset.dashRange;
      rerender();
    });
  });

  container.querySelector('#dashDatePicker')?.addEventListener('change', (e) => {
    dashState.selectedDate = e.target.value || today;
    rerender();
  });
  container.querySelector('#dashTodayDateBtn')?.addEventListener('click', () => {
    dashState.selectedDate = today;
    rerender();
  });

  container.querySelector('#dashBookApptBtn')?.addEventListener('click', () =>
    openAppointmentFormModal({ prefillDate: focusDate < today ? today : focusDate }, (appointment) => {
      dashState.selectedDate = appointment.date;
      rerender();
    })
  );
  container.querySelector('#dashNewInvoiceBtn')?.addEventListener('click', () => openInvoiceFormModal({}, rerender));
  container.querySelector('#dashAddFollowupBtn')?.addEventListener('click', () => openFollowupFormModal(null, rerender));
  container.querySelector('#dashPerfRadarBtn')?.addEventListener('click', () => navigate('recall-radar'));
  container.querySelector('#dashViewAnalyticsBtn')?.addEventListener('click', () => navigate('analytics'));
  container.querySelector('#dashAllFuBtn')?.addEventListener('click', () => { setFollowupsTab('all'); navigate('followups'); });
  container.querySelector('#dashOverdueMoreBtn')?.addEventListener('click', () => {
    setRecallQueueTab('overdue');
    navigate('recall-radar');
  });
  container.querySelector('#dashAllPatientsBtn')?.addEventListener('click', () => navigate('patients'));

  container.querySelectorAll('[data-dash-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.dashJump;
      if (target === 'patients-all') {
        setPatientsFilterPatch({ recallStatus: 'All', treatment: 'All', search: '' });
        navigate('patients');
      } else if (target === 'appointments-day') {
        setAppointmentsFilterPatch({ view: 'day', focusDate, statusFilter: 'All', dentistFilter: 'All', search: '' });
        navigate('appointments');
      } else if (target === 'appointments-all') {
        setAppointmentsFilterPatch({ view: 'list' });
        navigate('appointments');
      } else if (target === 'queue-overdue') {
        setRecallQueueTab('overdue');
        navigate('recall-radar');
      } else if (target === 'billing') {
        navigate('billing');
      } else if (target === 'followups-today') {
        setFollowupsTab('today');
        navigate('followups');
      } else if (target === 'analytics') {
        navigate('analytics');
      }
    });
  });

  container.querySelectorAll('[data-dash-complete-fu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleFollowupCompleted(btn.dataset.dashCompleteFu);
      showToast('Follow-up task completed.', 'success');
      rerender();
    });
  });

  container.querySelectorAll('[data-dash-pat]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.dashPat, rerender));
  });

  container.querySelectorAll('[data-dash-wa]').forEach((btn) => {
    btn.addEventListener('click', () => openWhatsAppModalForPatient(btn.dataset.dashWa, rerender));
  });

  requestAnimationFrame(() => {
    const perfCanvas = container.querySelector('#dashRecallPerfChart');
    if (perfCanvas) {
      drawRecallPerformanceChart(perfCanvas, {
        labels: perfCfg.points.map((pt) => pt.label),
        conversionRates: perfCfg.points.map((pt) => pt.conversionRate),
        completedCounts: perfCfg.points.map((pt) => pt.completed),
        actionableCounts: perfCfg.points.map((pt) => pt.actionable)
      });
    }

    const actCanvas = container.querySelector('#dashActivityChart');
    if (actCanvas) {
      drawGroupedBarChart(actCanvas, {
        labels: activityCfg.series.map((s) => s.label),
        primaryValues: activityCfg.series.map((s) => s.contacted),
        secondaryValues: activityCfg.series.map((s) => s.completed),
        primaryLabel: 'Contacts Logged',
        secondaryLabel: 'Completed Visits',
        primaryColor: '#2563EB',
        secondaryColor: '#14B8A6'
      });
    }

    const donutCanvas = container.querySelector('#dashStatusDonut');
    if (donutCanvas) {
      drawDonutChart(donutCanvas, {
        segments: [
          { label: 'Overdue', value: metrics.overdue, color: '#EF4444' },
          { label: 'Due Today / Soon', value: metrics.dueToday + metrics.dueSoon, color: '#F59E0B' },
          { label: 'Contacted', value: metrics.contacted, color: '#14B8A6' },
          { label: 'Upcoming', value: metrics.upcoming, color: '#2563EB' },
          { label: 'Completed', value: metrics.completed, color: '#16A34A' }
        ]
      });
    }

    const monthlyCanvas = container.querySelector('#dashMonthlyChart');
    if (monthlyCanvas) {
      drawGroupedBarChart(monthlyCanvas, {
        labels: trendCfg.series.map((x) => x.label),
        primaryValues: trendCfg.series.map((x) => x.scheduled),
        secondaryValues: trendCfg.series.map((x) => x.completed),
        primaryLabel: 'Scheduled Recalls',
        secondaryLabel: 'Completed Visits',
        primaryColor: '#2563EB',
        secondaryColor: '#14B8A6'
      });
    }
  });
}
