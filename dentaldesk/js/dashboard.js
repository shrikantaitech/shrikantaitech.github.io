import { drawDonutChart, drawGroupedBarChart } from './charts.js';
import { iconSvg } from './icons.js';
import { computeClinicMetrics, evaluatePatientRecall, RECALL_STATUS, renderRecallStatusLabel } from './recall-engine.js';
import { getFollowups, getPatientById, getPatients, toggleFollowupCompleted } from './storage.js';
import { addDays, diffDays, escapeHtml, formatDate, parseLocalDate, showToast, todayISO } from './utils.js';
import { computeMonthlyRecallSeries } from './analytics.js';
import { openPatientFormModal, openPatientProfileDrawer, openWhatsAppModalForPatient, setPatientsFilterPatch } from './patients.js';
import { setRecallQueueTab } from './recall-queue.js';
import { openFollowupFormModal, setFollowupsTab } from './followups.js';

const TIME_RANGES = [
  { key: 'all', label: 'All Time' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 90 Days' },
  { key: 'ytd', label: 'Year to Date' }
];

const dashState = {
  timeRange: 'all' // all | 30d | 90d | ytd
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

function filterDashboardRecords(patients, followups, windowInfo) {
  if (!windowInfo.start) {
    return { filteredPatients: patients, filteredFollowups: followups };
  }
  const { start, end } = windowInfo;

  const filteredPatients = patients.filter(
    (p) =>
      inDateWindow(p.nextRecallDate, start, end) ||
      inDateWindow(p.lastCompletedAt, start, end) ||
      inDateWindow(p.lastContactedAt, start, end) ||
      (p.recallHistory || []).some((h) => inDateWindow(h.date, start, end))
  );

  const filteredFollowups = followups.filter(
    (f) => inDateWindow(f.dueDate, start, end) || inDateWindow(f.completedAt, start, end)
  );

  return { filteredPatients, filteredFollowups };
}

/**
 * Computes Recall Activity (Contacts Logged vs Completed Visits) adapted to the selected Time Range.
 */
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
      subtitle: '5-day outreach contacts logged vs completed recalls',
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
      subtitle: 'Monthly outreach contacts logged vs completed recalls',
      series: months
    };
  }

  // Default ('all'): Last 7 Days daily view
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
    subtitle: 'Daily outreach contacts logged vs completed recalls',
    series: days
  };
}

/**
 * Computes Recall Trend (Scheduled vs Completed) adapted to the selected Time Range.
 */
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
 * Renders the Real-time Clinic Dashboard.
 * @param {HTMLElement} container
 * @param {(route: string) => void} navigate
 */
export function renderDashboardView(container, navigate) {
  const today = todayISO();
  const allPatients = getPatients();
  const allFollowups = getFollowups();

  const windowInfo = getTimeRangeWindow(dashState.timeRange, today);
  const { filteredPatients, filteredFollowups } = filterDashboardRecords(allPatients, allFollowups, windowInfo);
  const metrics = computeClinicMetrics(filteredPatients, filteredFollowups, today);

  const activityCfg = computeDashboardActivitySeries(filteredPatients, dashState.timeRange, today);
  const trendCfg = computeDashboardTrendSeries(filteredPatients, dashState.timeRange, today);

  const enrichedPatients = filteredPatients.map((p) => ({ ...p, eval: evaluatePatientRecall(p, today) }));

  const overduePatients = enrichedPatients
    .filter((p) => p.eval.status === RECALL_STATUS.OVERDUE)
    .sort((a, b) => a.nextRecallDate.localeCompare(b.nextRecallDate));

  const todaysFollowups = filteredFollowups
    .filter((f) => f.status !== 'Completed' && diffDays(f.dueDate, today) <= 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const recentPatients = [...allPatients]
    .map((p) => ({ ...p, eval: evaluatePatientRecall(p, today) }))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 5);

  const isFiltered = dashState.timeRange !== 'all';
  const rangeSummaryText = isFiltered
    ? `${formatDate(windowInfo.start)} – ${formatDate(windowInfo.end)} · ${filteredPatients.length} of ${allPatients.length} patients`
    : `All ${allPatients.length} stored patient records`;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Clinic Recall Overview</h2>
        <p class="page-subheading">Real-time recall radar · ${escapeHtml(rangeSummaryText)}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="dashAddFollowupBtn">${iconSvg('followups', 16)}<span>New Follow-up</span></button>
        <button type="button" class="btn btn-secondary" id="dashOpenQueueBtn">${iconSvg('radar', 16)}<span>Open Recall Queue</span></button>
        <button type="button" class="btn btn-primary" id="dashAddPatientBtn">${iconSvg('plus', 16)}<span>Add Patient</span></button>
      </div>
    </div>

    <div class="toolbar">
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <span style="font-size:13px; font-weight:600; color:var(--text-secondary);">Time Range</span>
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
      <div class="meta-inline">
        <span>${escapeHtml(windowInfo.label)}</span>
        ${isFiltered ? `<span class="meta-sep">·</span><span class="mono">${escapeHtml(formatDate(windowInfo.start))} – ${escapeHtml(formatDate(windowInfo.end))}</span>` : ''}
      </div>
    </div>

    ${
      metrics.overdue > 0
        ? `<div class="alert-banner alert-banner-danger" role="alert">
            <div style="display:flex; align-items:center; gap:10px; font-weight:600;">
              ${iconSvg('alertCircle', 18)}
              <span>Overdue Recall Alert: ${metrics.overdue} ${metrics.overdue === 1 ? 'patient has' : 'patients have'} passed their recall date${isFiltered ? ` in ${escapeHtml(windowInfo.label)}` : ''} and require outreach.</span>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" id="dashAlertQueueBtn">Review Overdue</button>
          </div>`
        : ''
    }

    <!-- 8 Live Metrics -->
    <div class="kpi-grid">
      <button type="button" class="kpi-card" data-dash-jump="patients-all">
        <div class="kpi-label"><span>${isFiltered ? 'Patients in Period' : 'Total Patients'}</span></div>
        <div class="kpi-value">${metrics.totalPatients}</div>
        <div class="kpi-meta">${isFiltered ? `Of ${allPatients.length} registered` : 'Registered clinic roster'}</div>
      </button>

      <button type="button" class="kpi-card kpi-tone-warning" data-dash-jump="queue-actionable">
        <div class="kpi-label"><span>Due for Recall</span></div>
        <div class="kpi-value">${metrics.dueForRecall}</div>
        <div class="kpi-meta">${metrics.dueToday} today · ${metrics.dueSoon} within 7d</div>
      </button>

      <button type="button" class="kpi-card kpi-tone-danger" data-dash-jump="queue-overdue">
        <div class="kpi-label"><span>Overdue Patients</span></div>
        <div class="kpi-value">${metrics.overdue}</div>
        <div class="kpi-meta">Past scheduled recall date</div>
      </button>

      <button type="button" class="kpi-card kpi-tone-primary" data-dash-jump="queue-upcoming">
        <div class="kpi-label"><span>Upcoming Recalls</span></div>
        <div class="kpi-value">${metrics.upcoming}</div>
        <div class="kpi-meta">More than 7 days remaining</div>
      </button>

      <button type="button" class="kpi-card kpi-tone-accent" data-dash-jump="queue-contacted">
        <div class="kpi-label"><span>Contacted Patients</span></div>
        <div class="kpi-value">${metrics.contacted}</div>
        <div class="kpi-meta">Awaiting clinic visit</div>
      </button>

      <button type="button" class="kpi-card" data-dash-jump="queue-completed">
        <div class="kpi-label"><span>Completed Recalls</span></div>
        <div class="kpi-value">${metrics.completed}</div>
        <div class="kpi-meta">Cycle visits completed</div>
      </button>

      <button type="button" class="kpi-card" data-dash-jump="followups-today">
        <div class="kpi-label"><span>Pending Follow-ups</span></div>
        <div class="kpi-value">${metrics.pendingFollowups}</div>
        <div class="kpi-meta">${metrics.overdueFollowups} overdue tasks</div>
      </button>

      <button type="button" class="kpi-card kpi-tone-accent" data-dash-jump="analytics">
        <div class="kpi-label"><span>Recall Conversion Rate</span></div>
        <div class="kpi-value">${metrics.conversionRate}%</div>
        <div class="kpi-meta">${metrics.completed} of ${metrics.dueForRecall + metrics.contacted + metrics.completed} actionable</div>
      </button>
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
        <button type="button" class="btn btn-sm btn-secondary" id="dashViewAnalyticsBtn">Detailed Analytics</button>
      </div>
      <div class="chart-canvas-wrap">
        <canvas id="dashMonthlyChart"></canvas>
      </div>
    </div>

    <!-- Actionable Lists -->
    <div class="dashboard-lists-grid">
      <!-- Today's Follow-up List -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Today's & Due Follow-ups</h3>
            <p class="card-subtitle">${todaysFollowups.length} pending</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="dashAllFuBtn">View all</button>
        </div>
        ${
          todaysFollowups.length
            ? `<div class="list-stack">
                ${todaysFollowups
                  .slice(0, 5)
                  .map((f) => {
                    const p = getPatientById(f.patientId);
                    const delta = diffDays(f.dueDate, today);
                    return `
                      <div class="list-row">
                        <div style="min-width:0;">
                          <div class="list-row-title truncate">${escapeHtml(p?.fullName || f.patientId)}</div>
                          <div class="list-row-sub truncate">${escapeHtml(f.reason)} · <span class="mono" style="${delta < 0 ? 'color:var(--danger);' : ''}">${delta < 0 ? `${Math.abs(delta)}d overdue` : 'Today'}</span></div>
                        </div>
                        <button type="button" class="btn btn-sm btn-secondary" data-dash-complete-fu="${escapeHtml(f.id)}" title="Mark follow-up completed">${iconSvg('check', 14)}</button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">All due follow-up tasks are cleared${isFiltered ? ' in this period' : ''}.</p>`
        }
      </div>

      <!-- Overdue Recall Patients -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Overdue Recall Patients</h3>
            <p class="card-subtitle">${overduePatients.length} overdue</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="dashOverdueMoreBtn">Queue</button>
        </div>
        ${
          overduePatients.length
            ? `<div class="list-stack">
                ${overduePatients
                  .slice(0, 5)
                  .map(
                    (p) => `
                  <div class="list-row">
                    <div style="min-width:0;">
                      <button type="button" class="btn-ghost" data-dash-pat="${escapeHtml(p.id)}" style="border:none; padding:0; font-weight:600; font-size:14px; background:transparent; text-align:left;">
                        ${escapeHtml(p.fullName)}
                      </button>
                      <div class="list-row-sub">${escapeHtml(p.treatmentType)} · <span class="mono" style="color:var(--danger);">${escapeHtml(p.eval.relativeLabel)}</span></div>
                    </div>
                    <button type="button" class="btn btn-sm btn-secondary" data-dash-wa="${escapeHtml(p.id)}" aria-label="WhatsApp ${escapeHtml(p.fullName)}">${iconSvg('message', 14)}</button>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No overdue recall patients${isFiltered ? ' in this period' : ''}.</p>`
        }
      </div>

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

  container.querySelectorAll('[data-dash-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dashState.timeRange = btn.dataset.dashRange;
      rerender();
    });
  });

  container.querySelector('#dashAddPatientBtn')?.addEventListener('click', () => openPatientFormModal(null, rerender));
  container.querySelector('#dashAddFollowupBtn')?.addEventListener('click', () => openFollowupFormModal(null, rerender));
  container.querySelector('#dashOpenQueueBtn')?.addEventListener('click', () => navigate('recall-queue'));
  container.querySelector('#dashAlertQueueBtn')?.addEventListener('click', () => {
    setRecallQueueTab('overdue');
    navigate('recall-queue');
  });
  container.querySelector('#dashViewAnalyticsBtn')?.addEventListener('click', () => navigate('analytics'));
  container.querySelector('#dashAllFuBtn')?.addEventListener('click', () => navigate('followups'));
  container.querySelector('#dashOverdueMoreBtn')?.addEventListener('click', () => {
    setRecallQueueTab('overdue');
    navigate('recall-queue');
  });
  container.querySelector('#dashAllPatientsBtn')?.addEventListener('click', () => navigate('patients'));

  container.querySelectorAll('[data-dash-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.dashJump;
      if (target === 'patients-all') {
        setPatientsFilterPatch({ recallStatus: 'All', treatment: 'All', search: '' });
        navigate('patients');
      } else if (target === 'queue-actionable') {
        setRecallQueueTab('actionable');
        navigate('recall-queue');
      } else if (target === 'queue-overdue') {
        setRecallQueueTab('overdue');
        navigate('recall-queue');
      } else if (target === 'queue-upcoming') {
        setRecallQueueTab('upcoming');
        navigate('recall-queue');
      } else if (target === 'queue-contacted') {
        setRecallQueueTab('contacted');
        navigate('recall-queue');
      } else if (target === 'queue-completed') {
        setRecallQueueTab('completed');
        navigate('recall-queue');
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
