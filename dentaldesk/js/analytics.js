import { drawDonutChart, drawGroupedBarChart, drawHorizontalBarChart } from './charts.js';
import { computeClinicMetrics, evaluatePatientRecall, RECALL_STATUS } from './recall-engine.js';
import { getCampaigns, getFollowups, getPatients, TREATMENT_TYPES } from './storage.js';
import { escapeHtml, parseLocalDate, todayISO } from './utils.js';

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
 * Renders the Clinic Analytics module strictly from stored records.
 * @param {HTMLElement} container
 */
export function renderAnalyticsView(container) {
  const patients = getPatients();
  const followups = getFollowups();
  const campaigns = getCampaigns();
  const metrics = computeClinicMetrics(patients, followups);

  const overduePct = metrics.totalPatients > 0
    ? Math.round((metrics.overdue / metrics.totalPatients) * 100)
    : 0;

  const fuTotal = followups.length;
  const fuCompletionPct = fuTotal > 0 ? Math.round((metrics.completedFollowups / fuTotal) * 100) : 0;

  // Treatment breakdown
  const treatmentRows = TREATMENT_TYPES.map((treatment) => {
    const list = patients.filter((p) => p.treatmentType === treatment);
    let overdue = 0;
    let dueSoon = 0;
    let completed = 0;
    for (const p of list) {
      const s = evaluatePatientRecall(p).status;
      if (s === RECALL_STATUS.OVERDUE) overdue++;
      else if (s === RECALL_STATUS.DUE_TODAY || s === RECALL_STATUS.DUE_SOON) dueSoon++;
      else if (s === RECALL_STATUS.COMPLETED) completed++;
    }
    const rate = list.length > 0 ? Math.round((completed / list.length) * 100) : 0;
    return { treatment, total: list.length, overdue, dueSoon, completed, rate };
  }).filter((r) => r.total > 0);

  // Campaign stats
  const campaignItems = campaigns.map((c) => {
    const statuses = c.patientStatuses || {};
    const ids = c.patientIds || [];
    const contacted = ids.filter((id) => statuses[id] === 'Contacted' || statuses[id] === 'Completed').length;
    const completed = ids.filter((id) => statuses[id] === 'Completed').length;
    return {
      name: c.name,
      total: ids.length,
      contacted,
      completed
    };
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Clinic Recall Analytics</h2>
        <p class="page-subheading">Live recall conversion, overdue rates, treatment distribution, and campaign execution metrics</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Patients</span></div>
        <div class="kpi-value">${metrics.totalPatients}</div>
        <div class="kpi-meta">Registered patient base</div>
      </div>
      <div class="kpi-card kpi-tone-accent">
        <div class="kpi-label"><span>Recall Completion Rate</span></div>
        <div class="kpi-value">${metrics.conversionRate}%</div>
        <div class="kpi-meta">${metrics.completed} completed of actionable pool</div>
      </div>
      <div class="kpi-card kpi-tone-danger">
        <div class="kpi-label"><span>Overdue Percentage</span></div>
        <div class="kpi-value">${overduePct}%</div>
        <div class="kpi-meta">${metrics.overdue} patients past due date</div>
      </div>
      <div class="kpi-card kpi-tone-primary">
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
            <h3 class="card-title">Treatment-wise Recall Distribution</h3>
            <p class="card-subtitle">Registered recall volume by dental treatment</p>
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
            <h3 class="card-title">Follow-up Performance</h3>
            <p class="card-subtitle">Pending, overdue, and completed outreach tasks</p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="anFollowupChart"></canvas>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Campaign Performance</h3>
            <p class="card-subtitle">Target reach vs manual contacts logged</p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="anCampaignChart"></canvas>
        </div>
      </div>
    </div>

    <div class="table-container" style="margin-top:18px;">
      <div style="padding:16px 20px; border-bottom:1px solid var(--border-hairline);">
        <h3 class="card-title">Treatment-wise Recall Summary</h3>
      </div>
      ${
        treatmentRows.length
          ? `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Treatment Type</th>
                    <th class="num">Total Patients</th>
                    <th class="num">Due / Due Soon</th>
                    <th class="num">Overdue</th>
                    <th class="num">Completed</th>
                    <th class="num">Completion %</th>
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
                      <td class="num mono">${r.completed}</td>
                      <td class="num mono">${r.rate}%</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state"><p class="empty-state-desc">Add patient records to populate treatment analytics.</p></div>`
      }
    </div>
  `;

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
      drawHorizontalBarChart(tCanvas, {
        items: treatmentRows.map((r, i) => ({
          label: r.treatment,
          value: r.total,
          color: i % 2 === 0 ? '#2563EB' : '#14B8A6'
        }))
      });
    }

    const fCanvas = container.querySelector('#anFollowupChart');
    if (fCanvas) {
      const onSchedulePending = Math.max(0, metrics.pendingFollowups - metrics.overdueFollowups);
      drawDonutChart(fCanvas, {
        segments: [
          { label: 'Completed', value: metrics.completedFollowups, color: '#14B8A6' },
          { label: 'On-Schedule Pending', value: onSchedulePending, color: '#2563EB' },
          { label: 'Overdue Tasks', value: metrics.overdueFollowups, color: '#EF4444' }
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
          labels: ['No Campaigns'],
          primaryValues: [0],
          secondaryValues: [0],
          primaryLabel: 'Targeted',
          secondaryLabel: 'Contacted'
        });
      }
    }
  });
}
