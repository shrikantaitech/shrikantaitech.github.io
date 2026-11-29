import { drawDonutChart, drawGroupedBarChart, drawHorizontalBarChart } from './charts.js';
import { iconSvg } from './icons.js';
import { computeClinicMetrics, evaluatePatientRecall, RECALL_STATUS } from './recall-engine.js';
import {
  getAppointments,
  getCampaigns,
  getFollowups,
  getInvoices,
  getPatients,
  getPatientTreatments,
  TREATMENT_TYPES
} from './storage.js';
import { addDays, escapeHtml, formatCurrency, formatDate, parseLocalDate, todayISO } from './utils.js';
import { exportPatientsCSV } from './patients.js';
import { exportAppointmentsCSV } from './appointments.js';
import { exportBillingCSV } from './billing.js';
import { exportFollowupsCSV } from './followups.js';

const REPORT_RANGES = [
  { key: 'all', label: 'All Time' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 90 Days' },
  { key: 'ytd', label: 'Year to Date' },
  { key: 'custom', label: 'Custom Range' }
];

const analyticsState = {
  range: 'all', // all | 30d | 90d | ytd | custom
  customStart: addDays(todayISO(), -29),
  customEnd: todayISO()
};

function getRangeBounds(today) {
  if (analyticsState.range === '30d') {
    return { start: addDays(today, -29), end: today, label: 'Last 30 Days' };
  }
  if (analyticsState.range === '90d') {
    return { start: addDays(today, -89), end: today, label: 'Last 90 Days' };
  }
  if (analyticsState.range === 'ytd') {
    return { start: `${today.slice(0, 4)}-01-01`, end: today, label: 'Year to Date' };
  }
  if (analyticsState.range === 'custom') {
    const start = analyticsState.customStart || addDays(today, -29);
    const end = analyticsState.customEnd || today;
    return start <= end
      ? { start, end, label: `${formatDate(start)} – ${formatDate(end)}` }
      : { start: end, end: start, label: `${formatDate(end)} – ${formatDate(start)}` };
  }
  return { start: null, end: null, label: 'All Time' };
}

function inWindow(iso, start, end) {
  if (!start && !end) return true;
  if (!iso) return false;
  if (start && iso < start) return false;
  if (end && iso > end) return false;
  return true;
}

/**
 * Computes monthly recall due vs completed counts across a 6-month window centered around today.
 * Strictly calculated from stored patient recall and completion dates.
 */
export function computeMonthlyRecallSeries(patients) {
  const base = parseLocalDate(todayISO());
  const months = [];
  for (let offset = -3; offset <= 2; offset++) {
    const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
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

  return months;
}

/**
 * Renders the DentalDesk Reports & Analytics module strictly from stored records.
 * @param {HTMLElement} container
 */
export function renderAnalyticsView(container) {
  const today = todayISO();
  const bounds = getRangeBounds(today);

  const allPatients = getPatients();
  const allFollowups = getFollowups();
  const allAppointments = getAppointments();
  const allInvoices = getInvoices();
  const allTreatments = getPatientTreatments();
  const campaigns = getCampaigns();

  const patients = bounds.start
    ? allPatients.filter(
        (p) =>
          inWindow(p.nextRecallDate, bounds.start, bounds.end) ||
          inWindow(p.lastCompletedAt, bounds.start, bounds.end) ||
          inWindow(p.registrationDate, bounds.start, bounds.end)
      )
    : allPatients;

  const followups = bounds.start
    ? allFollowups.filter((f) => inWindow(f.dueDate, bounds.start, bounds.end) || inWindow(f.completedAt, bounds.start, bounds.end))
    : allFollowups;

  const appointments = bounds.start
    ? allAppointments.filter((a) => inWindow(a.date, bounds.start, bounds.end))
    : allAppointments;

  const invoices = bounds.start
    ? allInvoices.filter((inv) => inWindow(inv.date, bounds.start, bounds.end))
    : allInvoices;

  const patientTreatments = bounds.start
    ? allTreatments.filter((t) => inWindow(t.date, bounds.start, bounds.end))
    : allTreatments;

  const metrics = computeClinicMetrics(patients, followups, today);

  const overduePct = metrics.totalPatients > 0 ? Math.round((metrics.overdue / metrics.totalPatients) * 100) : 0;
  const fuTotal = followups.length;
  const fuCompletionPct = fuTotal > 0 ? Math.round((metrics.completedFollowups / fuTotal) * 100) : 0;

  // Appointment metrics
  const apptCompleted = appointments.filter((a) => a.status === 'Completed').length;
  const apptCancelled = appointments.filter((a) => a.status === 'Cancelled').length;
  const apptNoShow = appointments.filter((a) => a.status === 'No-show').length;
  const apptActive = appointments.length - apptCompleted - apptCancelled - apptNoShow;
  const noShowRate = appointments.length > 0 ? Math.round(((apptNoShow + apptCancelled) / appointments.length) * 100) : 0;

  // Revenue & Outstanding
  const totalBilled = invoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0);
  const totalCollected = invoices.reduce((s, inv) => s + (Number(inv.paidAmount) || 0), 0);
  const totalOutstanding = invoices.reduce((s, inv) => s + Math.max(0, Number(inv.balance) || 0), 0);
  const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  // Treatment breakdown combining patient recall treatments & recorded clinical procedures
  const treatmentNameSet = new Set([
    ...TREATMENT_TYPES,
    ...patientTreatments.map((t) => t.treatmentName).filter(Boolean)
  ]);
  const treatmentRows = Array.from(treatmentNameSet)
    .map((treatment) => {
      const list = patients.filter((p) => p.treatmentType === treatment);
      const procList = patientTreatments.filter((t) => t.treatmentName === treatment);
      let overdue = 0;
      let dueSoon = 0;
      let completed = 0;
      for (const p of list) {
        const s = evaluatePatientRecall(p, today).status;
        if (s === RECALL_STATUS.OVERDUE) overdue++;
        else if (s === RECALL_STATUS.DUE_TODAY || s === RECALL_STATUS.DUE_SOON) dueSoon++;
        else if (s === RECALL_STATUS.COMPLETED) completed++;
      }
      const procRevenue = procList.reduce((s, t) => s + (Number(t.fee) || 0), 0);
      const rate = list.length > 0 ? Math.round((completed / list.length) * 100) : 0;
      return {
        treatment,
        total: list.length,
        procedures: procList.length,
        procRevenue,
        overdue,
        dueSoon,
        completed,
        rate
      };
    })
    .filter((r) => r.total > 0 || r.procedures > 0);

  const campaignItems = campaigns.map((c) => {
    const statuses = c.patientStatuses || {};
    const ids = c.patientIds || [];
    const contacted = ids.filter((id) => statuses[id] === 'Contacted' || statuses[id] === 'Completed').length;
    return { name: c.name, total: ids.length, contacted };
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Reports & Analytics</h2>
        <p class="page-subheading">Patient growth, appointment outcomes, treatment distribution, billing collections, and recall performance (${escapeHtml(bounds.label)})</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="repExpPatientsBtn">${iconSvg('download', 15)}<span>Patients CSV</span></button>
        <button type="button" class="btn btn-secondary" id="repExpApptsBtn">${iconSvg('download', 15)}<span>Appointments CSV</span></button>
        <button type="button" class="btn btn-secondary" id="repExpBillingBtn">${iconSvg('download', 15)}<span>Invoices CSV</span></button>
        <button type="button" class="btn btn-secondary" id="repExpFuBtn">${iconSvg('download', 15)}<span>Follow-ups CSV</span></button>
      </div>
    </div>

    <div class="toolbar">
      <div class="segmented-tabs" role="tablist" aria-label="Report date range">
        ${REPORT_RANGES.map(
          (r) => `
          <button type="button" class="seg-tab ${analyticsState.range === r.key ? 'active' : ''}" data-rep-range="${r.key}" role="tab" aria-selected="${analyticsState.range === r.key ? 'true' : 'false'}">
            ${escapeHtml(r.label)}
          </button>
        `
        ).join('')}
      </div>
      ${
        analyticsState.range === 'custom'
          ? `<div class="toolbar-group">
              <input id="repStartDate" type="date" class="input" style="width:auto;" value="${escapeHtml(analyticsState.customStart)}" aria-label="Report start date" />
              <span style="color:var(--text-muted); font-size:13px;">to</span>
              <input id="repEndDate" type="date" class="input" style="width:auto;" value="${escapeHtml(analyticsState.customEnd)}" aria-label="Report end date" />
            </div>`
          : `<div class="meta-inline"><span>${patients.length} patients</span><span class="meta-sep">·</span><span>${appointments.length} appointments</span><span class="meta-sep">·</span><span>${invoices.length} invoices</span></div>`
      }
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Patients in Cohort</span></div>
        <div class="kpi-value">${metrics.totalPatients}</div>
        <div class="kpi-meta">Of ${allPatients.length} registered</div>
      </div>
      <div class="kpi-card kpi-tone-accent">
        <div class="kpi-label"><span>Recall Conversion Rate</span></div>
        <div class="kpi-value">${metrics.conversionRate}%</div>
        <div class="kpi-meta">${metrics.completed} completed · ${overduePct}% overdue</div>
      </div>
      <div class="kpi-card kpi-tone-primary">
        <div class="kpi-label"><span>Appointments Tracked</span></div>
        <div class="kpi-value">${appointments.length}</div>
        <div class="kpi-meta">${apptCompleted} completed · ${noShowRate}% cancel/no-show</div>
      </div>
      <div class="kpi-card kpi-tone-accent">
        <div class="kpi-label"><span>Collected Revenue</span></div>
        <div class="kpi-value">${escapeHtml(formatCurrency(totalCollected))}</div>
        <div class="kpi-meta">${collectionRate}% of ${escapeHtml(formatCurrency(totalBilled))} billed</div>
      </div>
      <div class="kpi-card ${totalOutstanding > 0 ? 'kpi-tone-danger' : ''}">
        <div class="kpi-label"><span>Outstanding Balance</span></div>
        <div class="kpi-value">${escapeHtml(formatCurrency(totalOutstanding))}</div>
        <div class="kpi-meta">Across filtered invoices</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Follow-up Completion</span></div>
        <div class="kpi-value">${fuCompletionPct}%</div>
        <div class="kpi-meta">${metrics.completedFollowups} of ${fuTotal} tasks completed</div>
      </div>
    </div>

    <div class="dashboard-secondary-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Monthly Recall Trends</h3>
            <p class="card-subtitle">Scheduled recalls vs completed visits across 6 months</p>
          </div>
        </div>
        <div class="chart-canvas-wrap chart-canvas-wrap-tall">
          <canvas id="anMonthlyChart"></canvas>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Treatment-wise Distribution</h3>
            <p class="card-subtitle">Registered patient recall volume by treatment</p>
          </div>
        </div>
        <div class="chart-canvas-wrap chart-canvas-wrap-tall">
          <canvas id="anTreatmentChart"></canvas>
        </div>
      </div>
    </div>

    <div class="dashboard-secondary-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Appointment Outcome Breakdown</h3>
            <p class="card-subtitle">Completed, active, cancelled, and no-show bookings</p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="anAppointmentChart"></canvas>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Follow-up & Campaign Performance</h3>
            <p class="card-subtitle">Follow-up tasks & campaign outreach counts</p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="anCampaignChart"></canvas>
        </div>
      </div>
    </div>

    <div class="table-container" style="margin-top:18px;">
      <div style="padding:16px 20px; border-bottom:1px solid var(--border-hairline);">
        <h3 class="card-title">Treatment-wise Recall & Procedure Summary</h3>
      </div>
      ${
        treatmentRows.length
          ? `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Treatment Type</th>
                    <th class="num">Recall Roster</th>
                    <th class="num">Due / Soon</th>
                    <th class="num">Overdue</th>
                    <th class="num">Completed</th>
                    <th class="num">Logged Procedures</th>
                    <th class="num">Procedure Value</th>
                  </tr>
                </thead>
                <tbody>
                  ${treatmentRows
                    .map(
                      (r) => `
                    <tr>
                      <td style="font-weight:600;">${escapeHtml(r.treatment)}</td>
                      <td class="num mono">${r.total}</td>
                      <td class="num mono">${r.dueSoon}</td>
                      <td class="num mono" style="${r.overdue > 0 ? 'color:var(--danger); font-weight:600;' : ''}">${r.overdue}</td>
                      <td class="num mono">${r.completed} (${r.rate}%)</td>
                      <td class="num mono">${r.procedures}</td>
                      <td class="num mono">${escapeHtml(formatCurrency(r.procRevenue))}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state"><p class="empty-state-desc">Add patient or treatment records to populate analytics.</p></div>`
      }
    </div>
  `;

  container.querySelectorAll('[data-rep-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      analyticsState.range = btn.dataset.repRange;
      renderAnalyticsView(container);
    });
  });

  container.querySelector('#repStartDate')?.addEventListener('change', (e) => {
    analyticsState.customStart = e.target.value;
    renderAnalyticsView(container);
  });
  container.querySelector('#repEndDate')?.addEventListener('change', (e) => {
    analyticsState.customEnd = e.target.value;
    renderAnalyticsView(container);
  });

  container.querySelector('#repExpPatientsBtn')?.addEventListener('click', exportPatientsCSV);
  container.querySelector('#repExpApptsBtn')?.addEventListener('click', exportAppointmentsCSV);
  container.querySelector('#repExpBillingBtn')?.addEventListener('click', exportBillingCSV);
  container.querySelector('#repExpFuBtn')?.addEventListener('click', exportFollowupsCSV);

  requestAnimationFrame(() => {
    const monthly = computeMonthlyRecallSeries(patients);
    const mCanvas = container.querySelector('#anMonthlyChart');
    if (mCanvas) {
      drawGroupedBarChart(mCanvas, {
        labels: monthly.map((m) => m.label),
        primaryValues: monthly.map((m) => m.scheduled),
        secondaryValues: monthly.map((m) => m.completed),
        primaryLabel: 'Scheduled Recalls',
        secondaryLabel: 'Completed Visits',
        primaryColor: '#2563EB',
        secondaryColor: '#14B8A6'
      });
    }

    const tCanvas = container.querySelector('#anTreatmentChart');
    if (tCanvas) {
      const items = treatmentRows
        .filter((r) => r.total > 0 || r.procedures > 0)
        .slice(0, 8)
        .map((r, i) => ({
          label: r.treatment,
          value: r.total + r.procedures,
          color: i % 2 === 0 ? '#2563EB' : '#14B8A6'
        }));
      drawHorizontalBarChart(tCanvas, { items });
    }

    const aCanvas = container.querySelector('#anAppointmentChart');
    if (aCanvas) {
      drawDonutChart(aCanvas, {
        segments: [
          { label: 'Completed', value: apptCompleted, color: '#16A34A' },
          { label: 'Active / Scheduled', value: Math.max(0, apptActive), color: '#2563EB' },
          { label: 'Cancelled', value: apptCancelled, color: '#F59E0B' },
          { label: 'No-show', value: apptNoShow, color: '#EF4444' }
        ]
      });
    }

    const cCanvas = container.querySelector('#anCampaignChart');
    if (cCanvas) {
      if (campaignItems.length) {
        drawGroupedBarChart(cCanvas, {
          labels: campaignItems.map((c) => (c.name.length > 14 ? `${c.name.slice(0, 13)}…` : c.name)),
          primaryValues: campaignItems.map((c) => c.total),
          secondaryValues: campaignItems.map((c) => c.contacted),
          primaryLabel: 'Targeted',
          secondaryLabel: 'Contacted',
          primaryColor: '#2563EB',
          secondaryColor: '#F59E0B'
        });
      } else {
        drawGroupedBarChart(cCanvas, {
          labels: ['Follow-ups'],
          primaryValues: [fuTotal],
          secondaryValues: [metrics.completedFollowups],
          primaryLabel: 'Total Tasks',
          secondaryLabel: 'Completed'
        });
      }
    }
  });
}
