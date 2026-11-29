import { iconSvg } from './icons.js';
import { getFollowups, getPatientById, getPatients, getSettings, markPatientContacted, updateSettings } from './storage.js';
import {
  computeRecallPriority,
  computeRecallRevenueOpportunity,
  evaluatePatientRecall,
  formatIntervalLabel,
  RECALL_STATUS,
  renderRecallStatusLabel
} from './recall-engine.js';
import { closeModal, escapeHtml, formatCurrency, formatDate, openModal, sanitizePhoneForTel, showToast } from './utils.js';
import {
  openCompleteRecallModal,
  openPatientProfileDrawer,
  openQuickFollowupForPatient,
  openRescheduleRecallModal,
  openWhatsAppModalForPatient
} from './patients.js';
import { renderCampaignsView } from './campaigns.js';

const radarState = {
  section: 'queue', // queue | campaigns | opportunity
  tab: 'actionable', // actionable | overdue | dueToday | dueSoon | contacted | upcoming | completed
  sortBy: 'priority', // priority | dateAsc
  search: '',
  includeDueWeekInCalc: false
};

export function setRecallQueueTab(tab) {
  radarState.section = 'queue';
  radarState.tab = tab;
}

export function setRecallRadarSection(section) {
  radarState.section = section;
}

function openLogOutcomeModal(patientId, onDone) {
  const patient = getPatientById(patientId);
  if (!patient) return;

  openModal({
    title: `Log Outreach Outcome · ${patient.fullName}`,
    bodyHtml: `
      <form id="outcomeForm" class="form-grid">
        <div class="form-field">
          <label class="form-label" for="outChannel">Channel</label>
          <select id="outChannel" name="channel" class="select">
            <option value="Phone Call">Phone Call</option>
            <option value="WhatsApp">WhatsApp</option>
            <option value="SMS">SMS</option>
            <option value="In Person">In Person</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="outResult">Contact Outcome</label>
          <select id="outResult" name="outcome" class="select">
            <option value="Confirmed Interest">Confirmed Interest</option>
            <option value="Callback Requested">Callback Requested</option>
            <option value="No Answer">No Answer</option>
            <option value="Deferred / Travelling">Deferred / Travelling</option>
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="outNote">Outcome Note</label>
          <textarea id="outNote" name="note" class="textarea" placeholder="e.g., Asked to call back Saturday morning around 10 AM..."></textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="outCancelBtn">Cancel</button>
      <button type="submit" form="outcomeForm" class="btn btn-primary">Save Outreach Log</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#outCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#outcomeForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        markPatientContacted(patient.id, {
          channel: String(fd.channel),
          outcome: String(fd.outcome),
          note: String(fd.note || `Outreach outcome: ${fd.outcome}`)
        });
        closeModal();
        showToast(`Logged ${fd.outcome} for ${patient.fullName}. Recall stays open until visit completes.`, 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

function renderPriorityBadge(priority) {
  const cls =
    priority.level === 'High'
      ? 'status-overdue'
      : priority.level === 'Medium'
        ? 'status-due-today'
        : 'status-upcoming';
  return `<span class="status-label ${cls} mono">${priority.score}/100 · ${priority.level}</span>`;
}

function renderRevenueOpportunitySection(container, patients, rerender) {
  const settings = getSettings();
  const avgVal = Number(settings.avgRecallTreatmentValue) || 1500;
  const calc = computeRecallRevenueOpportunity(patients, avgVal, radarState.includeDueWeekInCalc);

  container.innerHTML = `
    <div class="revenue-calc-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Recall Revenue Opportunity Calculator</h3>
            <p class="card-subtitle">Estimate illustrative treatment value from unbooked overdue and due recalls</p>
          </div>
        </div>

        <div class="form-grid">
          <div class="form-field">
            <label class="form-label" for="revAvgInput">Average Treatment Value (INR ₹)</label>
            <input id="revAvgInput" type="number" min="0" step="100" class="input mono" value="${escapeHtml(avgVal)}" />
            <span class="form-hint">Editable clinic benchmark (default ₹1,500)</span>
          </div>

          <div class="form-field">
            <label class="form-label">Scope of Eligible Recalls</label>
            <label style="display:flex; align-items:center; gap:8px; min-height:40px; cursor:pointer; font-size:13px;">
              <input type="checkbox" id="revIncludeWeekCheck" ${radarState.includeDueWeekInCalc ? 'checked' : ''} />
              <span>Include Due This Week & Contacted (${calc.dueThisWeekCount + calc.contactedUnbookedCount})</span>
            </label>
          </div>
        </div>

        <div style="margin-top:16px; padding:16px; border-radius:var(--radius-md); background:var(--bg-canvas); border:1px solid var(--border-hairline);">
          <div class="detail-kv-label">Illustrative Potential Treatment Value</div>
          <div id="revTotalDisplay" class="mono" style="font-size:32px; font-weight:800; color:var(--primary); margin-top:4px;">
            ${escapeHtml(formatCurrency(calc.illustrativeTotal))}
          </div>
          <div id="revFormulaDisplay" class="meta-inline" style="margin-top:6px;">
            <span class="mono">${calc.eligibleCount} patients</span>
            <span class="meta-sep">×</span>
            <span class="mono">${escapeHtml(formatCurrency(calc.avgTreatmentValue))} avg visit value</span>
          </div>
        </div>

        <div class="alert-banner alert-banner-warning" style="margin-top:16px; margin-bottom:0;" role="note">
          <div style="display:flex; align-items:flex-start; gap:8px; font-size:13px;">
            ${iconSvg('info', 17)}
            <span>This is an illustrative potential treatment value, not guaranteed revenue or collected income.</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Live Cohort Breakdown</h3>
            <p class="card-subtitle">Calculated directly from local patient recall statuses</p>
          </div>
        </div>
        <div class="list-stack">
          <div class="list-row">
            <div>
              <div class="list-row-title">Overdue Recalls</div>
              <div class="list-row-sub">Patients past their recall due date</div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-weight:700;">${calc.overdueCount} patients</div>
              <div class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(formatCurrency(calc.overdueCount * calc.avgTreatmentValue))}</div>
            </div>
          </div>
          <div class="list-row">
            <div>
              <div class="list-row-title">Due Today & Next 7 Days</div>
              <div class="list-row-sub">Immediate weekly recall window</div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-weight:700;">${calc.dueThisWeekCount} patients</div>
              <div class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(formatCurrency(calc.dueThisWeekCount * calc.avgTreatmentValue))}</div>
            </div>
          </div>
          <div class="list-row">
            <div>
              <div class="list-row-title">Contacted (Awaiting Booking)</div>
              <div class="list-row-sub">Outreach logged, visit not yet completed</div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-weight:700;">${calc.contactedUnbookedCount} patients</div>
              <div class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(formatCurrency(calc.contactedUnbookedCount * calc.avgTreatmentValue))}</div>
            </div>
          </div>
        </div>
        <div style="margin-top:16px;">
          <button type="button" class="btn btn-primary" id="revJumpOverdueBtn">Action Overdue Patients in Queue</button>
        </div>
      </div>
    </div>
  `;

  const avgInput = container.querySelector('#revAvgInput');
  const weekCheck = container.querySelector('#revIncludeWeekCheck');

  const updateCalc = () => {
    const val = Math.max(0, Number(avgInput?.value) || 0);
    updateSettings({ avgRecallTreatmentValue: val });
    radarState.includeDueWeekInCalc = Boolean(weekCheck?.checked);
    rerender();
  };

  avgInput?.addEventListener('change', updateCalc);
  weekCheck?.addEventListener('change', updateCalc);

  container.querySelector('#revJumpOverdueBtn')?.addEventListener('click', () => {
    radarState.section = 'queue';
    radarState.tab = 'overdue';
    rerender();
  });
}

/**
 * Renders the Recall Radar core differentiator module (Priority Queue, Campaigns/WhatsApp, Revenue Opportunity).
 * @param {HTMLElement} container
 */
export function renderRecallQueueView(container) {
  const followups = getFollowups();
  const patients = getPatients().map((p) => ({
    ...p,
    eval: evaluatePatientRecall(p),
    priority: computeRecallPriority(p, followups)
  }));

  const counts = {
    actionable: 0,
    overdue: 0,
    dueToday: 0,
    dueSoon: 0,
    contacted: 0,
    upcoming: 0,
    completed: 0
  };

  for (const p of patients) {
    const s = p.eval.status;
    if (p.eval.isDueActionable) counts.actionable++;
    if (s === RECALL_STATUS.OVERDUE) counts.overdue++;
    else if (s === RECALL_STATUS.DUE_TODAY) counts.dueToday++;
    else if (s === RECALL_STATUS.DUE_SOON) counts.dueSoon++;
    else if (s === RECALL_STATUS.CONTACTED) counts.contacted++;
    else if (s === RECALL_STATUS.UPCOMING) counts.upcoming++;
    else if (s === RECALL_STATUS.COMPLETED) counts.completed++;
  }

  const rerender = () => renderRecallQueueView(container);

  const headerHtml = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Recall Radar — Patient Recall Engine</h2>
        <p class="page-subheading">Transparent priority scoring, multilingual WhatsApp outreach (EN / HI / MR), and recall recovery calculator</p>
      </div>
      <div class="page-actions">
        <div class="segmented-tabs" role="tablist" aria-label="Recall Radar workspaces">
          <button type="button" class="seg-tab ${radarState.section === 'queue' ? 'active' : ''}" data-radar-sec="queue">Priority Queue</button>
          <button type="button" class="seg-tab ${radarState.section === 'campaigns' ? 'active' : ''}" data-radar-sec="campaigns">Campaigns & WhatsApp</button>
          <button type="button" class="seg-tab ${radarState.section === 'opportunity' ? 'active' : ''}" data-radar-sec="opportunity">Revenue Opportunity</button>
        </div>
      </div>
    </div>

    <div class="alert-banner alert-banner-info" style="margin-bottom:18px;" role="note">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; font-size:13px;">
        ${iconSvg('info', 16)}
        <span>
          <strong>Recall Radar Workflow:</strong> Messages are prepared for manual sending. Recall Radar does not automatically send WhatsApp messages.
          · Your Recall Radar data is stored locally in this browser and is not automatically synchronized between devices.
        </span>
      </div>
    </div>
  `;

  if (radarState.section === 'campaigns') {
    container.innerHTML = `${headerHtml}<div id="radarCampaignsHost"></div>`;
    container.querySelectorAll('[data-radar-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        radarState.section = btn.dataset.radarSec;
        rerender();
      });
    });
    const host = container.querySelector('#radarCampaignsHost');
    if (host) renderCampaignsView(host);
    return;
  }

  if (radarState.section === 'opportunity') {
    container.innerHTML = `${headerHtml}<div id="radarOpportunityHost"></div>`;
    container.querySelectorAll('[data-radar-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        radarState.section = btn.dataset.radarSec;
        rerender();
      });
    });
    const host = container.querySelector('#radarOpportunityHost');
    if (host) renderRevenueOpportunitySection(host, patients, rerender);
    return;
  }

  const q = radarState.search.trim().toLowerCase();
  const filtered = patients.filter((p) => {
    if (q) {
      const hay = `${p.id} ${p.fullName} ${p.mobile} ${p.treatmentType} ${p.dentistName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const s = p.eval.status;
    if (radarState.tab === 'actionable') return p.eval.isDueActionable;
    if (radarState.tab === 'overdue') return s === RECALL_STATUS.OVERDUE;
    if (radarState.tab === 'dueToday') return s === RECALL_STATUS.DUE_TODAY;
    if (radarState.tab === 'dueSoon') return s === RECALL_STATUS.DUE_SOON;
    if (radarState.tab === 'contacted') return s === RECALL_STATUS.CONTACTED;
    if (radarState.tab === 'upcoming') return s === RECALL_STATUS.UPCOMING;
    if (radarState.tab === 'completed') return s === RECALL_STATUS.COMPLETED;
    return true;
  });

  filtered.sort((a, b) => {
    if (radarState.sortBy === 'priority') {
      if (b.priority.score !== a.priority.score) return b.priority.score - a.priority.score;
    }
    if (a.eval.urgencyRank !== b.eval.urgencyRank) return a.eval.urgencyRank - b.eval.urgencyRank;
    return a.nextRecallDate.localeCompare(b.nextRecallDate);
  });

  const tabs = [
    { key: 'actionable', label: 'Due Queue', count: counts.actionable },
    { key: 'overdue', label: 'Overdue', count: counts.overdue },
    { key: 'dueToday', label: 'Due Today', count: counts.dueToday },
    { key: 'dueSoon', label: 'Due Soon (7d)', count: counts.dueSoon },
    { key: 'contacted', label: 'Contacted', count: counts.contacted },
    { key: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { key: 'completed', label: 'Completed', count: counts.completed }
  ];

  container.innerHTML = `
    ${headerHtml}

    <div class="toolbar">
      <div class="segmented-tabs" role="tablist" aria-label="Recall queue filters">
        ${tabs
          .map(
            (t) => `
          <button
            type="button"
            class="seg-tab ${radarState.tab === t.key ? 'active' : ''}"
            data-qtab="${t.key}"
            role="tab"
            aria-selected="${radarState.tab === t.key ? 'true' : 'false'}"
          >
            <span>${t.label}</span>
            <span class="mono" style="opacity:0.75;">${t.count}</span>
          </button>
        `
          )
          .join('')}
      </div>

      <div class="toolbar-group">
        <select id="queueSortSelect" class="select" aria-label="Sort recall queue">
          <option value="priority" ${radarState.sortBy === 'priority' ? 'selected' : ''}>Sort: Priority Score</option>
          <option value="dateAsc" ${radarState.sortBy === 'dateAsc' ? 'selected' : ''}>Sort: Earliest Due Date</option>
        </select>
        <input
          type="search"
          id="queueSearchInput"
          class="input"
          placeholder="Filter queue by patient or treatment..."
          value="${escapeHtml(radarState.search)}"
          aria-label="Filter recall queue"
        />
      </div>
    </div>

    <div class="table-container">
      ${
        filtered.length
          ? `<div class="table-scroll">
              <table class="data-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Transparent Priority Score</th>
                    <th>Recall Due & Treatment</th>
                    <th>Status</th>
                    <th class="num">Outreach & Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((p) => {
                      const telHref = sanitizePhoneForTel(p.mobile);
                      return `
                        <tr>
                          <td data-label="Patient">
                            <button type="button" class="btn-ghost" data-q-profile="${escapeHtml(p.id)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                              ${escapeHtml(p.fullName)}
                            </button>
                            <div class="meta-inline">
                              <span class="mono">${escapeHtml(p.id)}</span>
                              <span class="meta-sep">·</span>
                              <span class="mono">${escapeHtml(p.mobile)}</span>
                            </div>
                          </td>
                          <td data-label="Priority Score">
                            <div class="priority-score-cell">
                              <div class="priority-score-head">${renderPriorityBadge(p.priority)}</div>
                              <div class="priority-reasons">${escapeHtml(p.priority.reasons.join(' · '))}</div>
                            </div>
                          </td>
                          <td data-label="Recall Due">
                            <div class="mono" style="font-weight:600; font-size:13px;">${escapeHtml(formatDate(p.nextRecallDate))} · ${escapeHtml(p.eval.relativeLabel)}</div>
                            <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.treatmentType)} · ${escapeHtml(formatIntervalLabel(p.recallInterval, p.customIntervalDays))}</div>
                          </td>
                          <td data-label="Status">
                            ${renderRecallStatusLabel(p.eval.status)}
                          </td>
                          <td class="num" data-label="Actions">
                            <div class="table-row-actions">
                              <button type="button" class="btn btn-sm btn-secondary" title="WhatsApp outreach" data-q-wa="${escapeHtml(p.id)}">${iconSvg('message', 14)}<span>WhatsApp</span></button>
                              <a href="tel:${escapeHtml(telHref)}" class="icon-btn" title="Call patient" aria-label="Call ${escapeHtml(p.fullName)}">${iconSvg('phone', 15)}</a>
                              <button type="button" class="btn btn-sm btn-secondary" title="Log contact outcome" data-q-outcome="${escapeHtml(p.id)}">Log Outcome</button>
                              <button type="button" class="btn btn-sm btn-secondary" title="Schedule follow-up" data-q-followup="${escapeHtml(p.id)}">Follow-up</button>
                              <button type="button" class="btn btn-sm btn-secondary" title="Reschedule recall" data-q-resched="${escapeHtml(p.id)}">Reschedule</button>
                              ${
                                p.eval.status !== RECALL_STATUS.COMPLETED
                                  ? `<button type="button" class="btn btn-sm btn-accent" title="Mark recall completed" data-q-complete="${escapeHtml(p.id)}">${iconSvg('check', 14)}<span>Complete</span></button>`
                                  : ''
                              }
                            </div>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state">
              <div class="empty-state-icon">${iconSvg('radar', 22)}</div>
              <div class="empty-state-title">No patients in this queue bucket</div>
              <p class="empty-state-desc">Switch to another recall status tab or adjust your search filter.</p>
            </div>`
      }
    </div>
  `;

  container.querySelectorAll('[data-radar-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      radarState.section = btn.dataset.radarSec;
      rerender();
    });
  });

  container.querySelectorAll('[data-qtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      radarState.tab = btn.dataset.qtab;
      rerender();
    });
  });

  container.querySelector('#queueSortSelect')?.addEventListener('change', (e) => {
    radarState.sortBy = e.target.value;
    rerender();
  });

  container.querySelector('#queueSearchInput')?.addEventListener('input', (e) => {
    radarState.search = e.target.value;
    rerender();
    const inp = container.querySelector('#queueSearchInput');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  container.querySelectorAll('[data-q-profile]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.qProfile, rerender));
  });

  container.querySelectorAll('[data-q-wa]').forEach((btn) => {
    btn.addEventListener('click', () => openWhatsAppModalForPatient(btn.dataset.qWa, rerender));
  });

  container.querySelectorAll('[data-q-outcome]').forEach((btn) => {
    btn.addEventListener('click', () => openLogOutcomeModal(btn.dataset.qOutcome, rerender));
  });

  container.querySelectorAll('[data-q-followup]').forEach((btn) => {
    btn.addEventListener('click', () => openQuickFollowupForPatient(btn.dataset.qFollowup, rerender));
  });

  container.querySelectorAll('[data-q-resched]').forEach((btn) => {
    btn.addEventListener('click', () => openRescheduleRecallModal(btn.dataset.qResched, rerender));
  });

  container.querySelectorAll('[data-q-complete]').forEach((btn) => {
    btn.addEventListener('click', () => openCompleteRecallModal(btn.dataset.qComplete, rerender));
  });
}
