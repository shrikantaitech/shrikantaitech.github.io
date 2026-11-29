import { iconSvg } from './icons.js';
import { getPatients, markPatientContacted } from './storage.js';
import { evaluatePatientRecall, formatIntervalLabel, RECALL_STATUS, renderRecallStatusLabel } from './recall-engine.js';
import { escapeHtml, formatDate, sanitizePhoneForTel, showToast } from './utils.js';
import {
  openCompleteRecallModal,
  openPatientProfileDrawer,
  openQuickFollowupForPatient,
  openRescheduleRecallModal,
  openWhatsAppModalForPatient
} from './patients.js';

const queueState = {
  tab: 'actionable', // actionable | overdue | dueToday | dueSoon | contacted | upcoming | completed
  search: ''
};

export function setRecallQueueTab(tab) {
  queueState.tab = tab;
}

/**
 * Renders the Intelligent Recall Queue screen.
 * @param {HTMLElement} container
 */
export function renderRecallQueueView(container) {
  const patients = getPatients().map((p) => ({
    ...p,
    eval: evaluatePatientRecall(p)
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

  const q = queueState.search.trim().toLowerCase();
  const filtered = patients.filter((p) => {
    if (q) {
      const hay = `${p.id} ${p.fullName} ${p.mobile} ${p.treatmentType} ${p.dentistName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const s = p.eval.status;
    if (queueState.tab === 'actionable') return p.eval.isDueActionable;
    if (queueState.tab === 'overdue') return s === RECALL_STATUS.OVERDUE;
    if (queueState.tab === 'dueToday') return s === RECALL_STATUS.DUE_TODAY;
    if (queueState.tab === 'dueSoon') return s === RECALL_STATUS.DUE_SOON;
    if (queueState.tab === 'contacted') return s === RECALL_STATUS.CONTACTED;
    if (queueState.tab === 'upcoming') return s === RECALL_STATUS.UPCOMING;
    if (queueState.tab === 'completed') return s === RECALL_STATUS.COMPLETED;
    return true;
  });

  filtered.sort((a, b) => {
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
    <div class="page-header">
      <div>
        <h2 class="page-heading">Intelligent Recall Queue</h2>
        <p class="page-subheading">Automatically prioritized by recall due dates · Contacted recalls remain open until completed</p>
      </div>
    </div>

    <div class="toolbar">
      <div class="segmented-tabs" role="tablist" aria-label="Recall queue filters">
        ${tabs
          .map(
            (t) => `
          <button
            type="button"
            class="seg-tab ${queueState.tab === t.key ? 'active' : ''}"
            data-qtab="${t.key}"
            role="tab"
            aria-selected="${queueState.tab === t.key ? 'true' : 'false'}"
          >
            <span>${t.label}</span>
            <span class="mono" style="opacity:0.75;">${t.count}</span>
          </button>
        `
          )
          .join('')}
      </div>

      <div class="toolbar-group">
        <input
          type="search"
          id="queueSearchInput"
          class="input"
          placeholder="Filter queue by patient or treatment..."
          value="${escapeHtml(queueState.search)}"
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
                    <th>Treatment & Interval</th>
                    <th>Recall Due</th>
                    <th>Status</th>
                    <th class="num">Queue Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((p) => {
                      const telHref = sanitizePhoneForTel(p.mobile);
                      const lastNote = p.recallHistory?.[0]?.note || p.clinicalNotes || '';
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
                          <td data-label="Treatment">
                            <div style="font-weight:500;">${escapeHtml(p.treatmentType)}</div>
                            <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(formatIntervalLabel(p.recallInterval, p.customIntervalDays))} · ${escapeHtml(p.dentistName || '—')}</div>
                          </td>
                          <td data-label="Recall Due">
                            <div class="mono" style="font-weight:600; font-size:13px;">${escapeHtml(formatDate(p.nextRecallDate))}</div>
                            <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.eval.relativeLabel)}${lastNote ? ` · ${escapeHtml(lastNote.slice(0, 42))}${lastNote.length > 42 ? '…' : ''}` : ''}</div>
                          </td>
                          <td data-label="Status">
                            ${renderRecallStatusLabel(p.eval.status)}
                          </td>
                          <td class="num" data-label="Actions">
                            <div class="table-row-actions">
                              <button type="button" class="btn btn-sm btn-secondary" title="WhatsApp outreach" data-q-wa="${escapeHtml(p.id)}">${iconSvg('message', 14)}<span>WhatsApp</span></button>
                              <a href="tel:${escapeHtml(telHref)}" class="icon-btn" title="Call patient" aria-label="Call ${escapeHtml(p.fullName)}">${iconSvg('phone', 15)}</a>
                              ${
                                p.eval.status !== RECALL_STATUS.CONTACTED && p.eval.status !== RECALL_STATUS.COMPLETED
                                  ? `<button type="button" class="btn btn-sm btn-secondary" title="Mark contacted" data-q-contacted="${escapeHtml(p.id)}">Contacted</button>`
                                  : ''
                              }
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

  const rerender = () => renderRecallQueueView(container);

  container.querySelectorAll('[data-qtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      queueState.tab = btn.dataset.qtab;
      rerender();
    });
  });

  container.querySelector('#queueSearchInput')?.addEventListener('input', (e) => {
    queueState.search = e.target.value;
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

  container.querySelectorAll('[data-q-contacted]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = markPatientContacted(btn.dataset.qContacted, {
        channel: 'Phone / Staff',
        note: 'Marked contacted from Recall Queue.'
      });
      if (p) showToast(`${p.fullName} marked Contacted (recall stays open until visit completes).`, 'success');
      rerender();
    });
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
