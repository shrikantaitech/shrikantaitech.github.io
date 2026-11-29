import { iconSvg } from './icons.js';
import {
  deleteFollowup,
  getFollowups,
  getPatientById,
  getPatients,
  rescheduleFollowup,
  saveFollowup,
  toggleFollowupCompleted
} from './storage.js';
import {
  addDays,
  closeModal,
  diffDays,
  downloadCSV,
  escapeHtml,
  formatDate,
  openConfirmDialog,
  openModal,
  showToast,
  todayISO
} from './utils.js';
import { openPatientProfileDrawer } from './patients.js';

const fuState = {
  tab: 'today', // today | overdue | upcoming | completed | all
  priority: 'All'
};

export function setFollowupsTab(tab) {
  fuState.tab = tab;
}

export function openFollowupFormModal(editingId = null, onSaved = null) {
  const patients = getPatients();
  const existing = editingId ? getFollowups().find((f) => f.id === editingId) : null;

  if (!patients.length) {
    showToast('Add at least one patient before creating a follow-up task.', 'warning');
    return;
  }

  const patientOptions = patients
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" ${existing?.patientId === p.id ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)})</option>`
    )
    .join('');

  openModal({
    title: existing ? 'Edit Follow-up Task' : 'Create Follow-up Task',
    bodyHtml: `
      <form id="followupForm" class="form-grid" novalidate>
        <div class="form-field form-field-full">
          <label class="form-label" for="fuPatientSelect">Patient *</label>
          <select id="fuPatientSelect" name="patientId" class="select" required>${patientOptions}</select>
        </div>

        <div class="form-field">
          <label class="form-label" for="fuDateInput">Follow-up Date *</label>
          <input id="fuDateInput" name="dueDate" type="date" class="input" required value="${escapeHtml(existing?.dueDate || todayISO())}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="fuPrioritySelect">Priority</label>
          <select id="fuPrioritySelect" name="priority" class="select">
            ${['High', 'Medium', 'Low'].map((pr) => `<option value="${pr}" ${(existing?.priority || 'Medium') === pr ? 'selected' : ''}>${pr}</option>`).join('')}
          </select>
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="fuReasonInput">Follow-up Reason *</label>
          <input id="fuReasonInput" name="reason" type="text" class="input" required placeholder="e.g., Confirm hygiene appointment slot" value="${escapeHtml(existing?.reason || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="fuStatusSelect">Status</label>
          <select id="fuStatusSelect" name="status" class="select">
            <option value="Pending" ${(existing?.status || 'Pending') === 'Pending' ? 'selected' : ''}>Pending</option>
            <option value="Completed" ${existing?.status === 'Completed' ? 'selected' : ''}>Completed</option>
          </select>
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="fuNotesInput">Notes</label>
          <textarea id="fuNotesInput" name="notes" class="textarea" placeholder="Call timing preference, clinical context...">${escapeHtml(existing?.notes || '')}</textarea>
        </div>

        <div id="fuFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="fuCancelBtn">Cancel</button>
      <button type="submit" form="followupForm" class="btn btn-primary">${existing ? 'Save Task' : 'Create Follow-up'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#followupForm');
      const errEl = bodyEl.querySelector('#fuFormError');
      footerEl.querySelector('#fuCancelBtn')?.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const res = saveFollowup(Object.fromEntries(fd.entries()), editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast(existing ? 'Follow-up task updated.' : 'Follow-up task created.', 'success');
        if (typeof onSaved === 'function') onSaved();
      });
    }
  });
}

function openRescheduleTaskModal(task, onDone) {
  openModal({
    title: 'Reschedule Follow-up Task',
    bodyHtml: `
      <form id="reschedTaskForm" class="form-grid">
        <div class="form-field form-field-full">
          <label class="form-label" for="reschedTaskDate">New Follow-up Date</label>
          <input id="reschedTaskDate" name="dueDate" type="date" class="input" value="${escapeHtml(task.dueDate)}" required />
          <div style="display:flex; gap:8px; margin-top:8px;">
            <button type="button" class="btn btn-sm btn-secondary" data-quick-days="1">+1 Day</button>
            <button type="button" class="btn btn-sm btn-secondary" data-quick-days="3">+3 Days</button>
            <button type="button" class="btn btn-sm btn-secondary" data-quick-days="7">+7 Days</button>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="rtCancelBtn">Cancel</button>
      <button type="submit" form="reschedTaskForm" class="btn btn-primary">Reschedule</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const dateInput = bodyEl.querySelector('#reschedTaskDate');
      bodyEl.querySelectorAll('[data-quick-days]').forEach((btn) => {
        btn.addEventListener('click', () => {
          dateInput.value = addDays(todayISO(), Number(btn.dataset.quickDays));
        });
      });
      footerEl.querySelector('#rtCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#reschedTaskForm').addEventListener('submit', (e) => {
        e.preventDefault();
        rescheduleFollowup(task.id, dateInput.value);
        closeModal();
        showToast('Follow-up rescheduled.', 'success');
        onDone();
      });
    }
  });
}

export function exportFollowupsCSV() {
  const followups = getFollowups();
  const rows = followups.map((f) => {
    const p = getPatientById(f.patientId);
    return {
      id: f.id,
      patientId: f.patientId,
      patientName: p?.fullName || 'Unknown',
      mobile: p?.mobile || '',
      dueDate: f.dueDate,
      reason: f.reason,
      priority: f.priority,
      status: f.status,
      notes: f.notes
    };
  });

  downloadCSV(
    `shrikantai-followups-${todayISO()}.csv`,
    [
      { key: 'id', label: 'Task ID' },
      { key: 'patientId', label: 'Patient ID' },
      { key: 'patientName', label: 'Patient Name' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'dueDate', label: 'Follow-up Date' },
      { key: 'reason', label: 'Reason' },
      { key: 'priority', label: 'Priority' },
      { key: 'status', label: 'Status' },
      { key: 'notes', label: 'Notes' }
    ],
    rows
  );
  showToast(`Exported ${rows.length} follow-up tasks to CSV.`, 'success');
}

function renderPriorityLabel(priority) {
  if (priority === 'High') return `<span class="status-label status-overdue">${iconSvg('alertCircle', 12)}<span>High</span></span>`;
  if (priority === 'Medium') return `<span class="status-label status-due-today">${iconSvg('clock', 12)}<span>Medium</span></span>`;
  return `<span class="status-label status-upcoming"><span>Low</span></span>`;
}

/**
 * Renders the Follow-ups Management module.
 * @param {HTMLElement} container
 */
export function renderFollowupsView(container) {
  const today = todayISO();
  const all = getFollowups().map((f) => ({
    ...f,
    patient: getPatientById(f.patientId),
    delta: diffDays(f.dueDate, today)
  }));

  const buckets = {
    today: all.filter((f) => f.status !== 'Completed' && f.delta === 0),
    overdue: all.filter((f) => f.status !== 'Completed' && f.delta < 0),
    upcoming: all.filter((f) => f.status !== 'Completed' && f.delta > 0),
    completed: all.filter((f) => f.status === 'Completed'),
    all
  };

  let visible = buckets[fuState.tab] || buckets.today;
  if (fuState.priority !== 'All') {
    visible = visible.filter((f) => f.priority === fuState.priority);
  }

  visible.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const tabs = [
    { key: 'today', label: "Today's Tasks", count: buckets.today.length },
    { key: 'overdue', label: 'Overdue', count: buckets.overdue.length },
    { key: 'upcoming', label: 'Upcoming', count: buckets.upcoming.length },
    { key: 'completed', label: 'Completed', count: buckets.completed.length },
    { key: 'all', label: 'All Tasks', count: buckets.all.length }
  ];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Follow-up Tasks</h2>
        <p class="page-subheading">Assign patient outreach calls, monitor overdue reminders, and track task completion</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="fuExportBtn">${iconSvg('download', 16)}<span>Export CSV</span></button>
        <button type="button" class="btn btn-primary" id="fuAddBtn">${iconSvg('plus', 16)}<span>New Follow-up</span></button>
      </div>
    </div>

    ${
      buckets.overdue.length > 0
        ? `<div class="alert-banner alert-banner-danger" role="alert">
            <div style="display:flex; align-items:center; gap:10px; font-weight:600;">
              ${iconSvg('alertCircle', 18)}
              <span>${buckets.overdue.length} overdue follow-up ${buckets.overdue.length === 1 ? 'task needs' : 'tasks need'} immediate attention.</span>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" id="fuJumpOverdueBtn">View Overdue</button>
          </div>`
        : ''
    }

    <div class="toolbar">
      <div class="segmented-tabs" role="tablist" aria-label="Follow-up task views">
        ${tabs
          .map(
            (t) => `
          <button type="button" class="seg-tab ${fuState.tab === t.key ? 'active' : ''}" data-futab="${t.key}">
            <span>${t.label}</span>
            <span class="mono" style="opacity:0.75;">${t.count}</span>
          </button>
        `
          )
          .join('')}
      </div>

      <div class="toolbar-group">
        <select id="fuPriorityFilter" class="select" aria-label="Filter by priority">
          <option value="All" ${fuState.priority === 'All' ? 'selected' : ''}>All Priorities</option>
          <option value="High" ${fuState.priority === 'High' ? 'selected' : ''}>High Priority</option>
          <option value="Medium" ${fuState.priority === 'Medium' ? 'selected' : ''}>Medium Priority</option>
          <option value="Low" ${fuState.priority === 'Low' ? 'selected' : ''}>Low Priority</option>
        </select>
      </div>
    </div>

    <div class="table-container">
      ${
        visible.length
          ? `<div class="table-scroll">
              <table class="data-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Reason & Notes</th>
                    <th>Follow-up Date</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th class="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${visible
                    .map((f) => {
                      const isOverdue = f.status !== 'Completed' && f.delta < 0;
                      return `
                        <tr>
                          <td data-label="Patient">
                            <button type="button" class="btn-ghost" data-fu-patient="${escapeHtml(f.patientId)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                              ${escapeHtml(f.patient?.fullName || f.patientId)}
                            </button>
                            <div class="meta-inline">
                              <span class="mono">${escapeHtml(f.patientId)}</span>
                              ${f.patient?.mobile ? `<span class="meta-sep">·</span><span class="mono">${escapeHtml(f.patient.mobile)}</span>` : ''}
                            </div>
                          </td>
                          <td data-label="Reason">
                            <div style="font-weight:600;">${escapeHtml(f.reason)}</div>
                            ${f.notes ? `<div style="font-size:12px; color:var(--text-muted); margin-top:2px;">${escapeHtml(f.notes)}</div>` : ''}
                          </td>
                          <td data-label="Date">
                            <div class="mono" style="font-size:13px; font-weight:600; ${isOverdue ? 'color:var(--danger);' : ''}">${escapeHtml(formatDate(f.dueDate))}</div>
                            <div style="font-size:12px; color:var(--text-muted);">${f.delta === 0 ? 'Today' : f.delta < 0 ? `${Math.abs(f.delta)}d overdue` : `In ${f.delta}d`}</div>
                          </td>
                          <td data-label="Priority">${renderPriorityLabel(f.priority)}</td>
                          <td data-label="Status">
                            ${
                              f.status === 'Completed'
                                ? `<span class="status-label status-completed">${iconSvg('checkCircle', 12)}<span>Completed</span></span>`
                                : isOverdue
                                  ? `<span class="status-label status-overdue">${iconSvg('alertCircle', 12)}<span>Overdue</span></span>`
                                  : `<span class="status-label status-due-soon">${iconSvg('clock', 12)}<span>Pending</span></span>`
                            }
                          </td>
                          <td class="num" data-label="Actions">
                            <div class="table-row-actions">
                              <button type="button" class="btn btn-sm ${f.status === 'Completed' ? 'btn-secondary' : 'btn-accent'}" data-fu-toggle="${escapeHtml(f.id)}">
                                ${iconSvg('check', 14)}<span>${f.status === 'Completed' ? 'Reopen' : 'Complete'}</span>
                              </button>
                              <button type="button" class="btn btn-sm btn-secondary" data-fu-resched="${escapeHtml(f.id)}">Reschedule</button>
                              <button type="button" class="icon-btn" title="Edit task" aria-label="Edit task" data-fu-edit="${escapeHtml(f.id)}">${iconSvg('edit', 15)}</button>
                              <button type="button" class="icon-btn" title="Delete task" aria-label="Delete task" data-fu-del="${escapeHtml(f.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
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
              <div class="empty-state-icon">${iconSvg('followups', 22)}</div>
              <div class="empty-state-title">No tasks in this view</div>
              <p class="empty-state-desc">Create a follow-up task to coordinate patient callback reminders and confirm bookings.</p>
              <button type="button" class="btn btn-primary" id="fuEmptyAddBtn">${iconSvg('plus', 16)}<span>Create Follow-up</span></button>
            </div>`
      }
    </div>
  `;

  const rerender = () => renderFollowupsView(container);

  container.querySelector('#fuAddBtn')?.addEventListener('click', () => openFollowupFormModal(null, rerender));
  container.querySelector('#fuEmptyAddBtn')?.addEventListener('click', () => openFollowupFormModal(null, rerender));
  container.querySelector('#fuExportBtn')?.addEventListener('click', exportFollowupsCSV);

  container.querySelector('#fuJumpOverdueBtn')?.addEventListener('click', () => {
    fuState.tab = 'overdue';
    rerender();
  });

  container.querySelectorAll('[data-futab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fuState.tab = btn.dataset.futab;
      rerender();
    });
  });

  container.querySelector('#fuPriorityFilter')?.addEventListener('change', (e) => {
    fuState.priority = e.target.value;
    rerender();
  });

  container.querySelectorAll('[data-fu-patient]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.fuPatient, rerender));
  });

  container.querySelectorAll('[data-fu-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = toggleFollowupCompleted(btn.dataset.fuToggle);
      if (updated) {
        showToast(updated.status === 'Completed' ? 'Follow-up marked completed.' : 'Follow-up reopened.', 'success');
      }
      rerender();
    });
  });

  container.querySelectorAll('[data-fu-resched]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const task = getFollowups().find((f) => f.id === btn.dataset.fuResched);
      if (task) openRescheduleTaskModal(task, rerender);
    });
  });

  container.querySelectorAll('[data-fu-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openFollowupFormModal(btn.dataset.fuEdit, rerender));
  });

  container.querySelectorAll('[data-fu-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Follow-up Task',
        message: 'Are you sure you want to delete this follow-up task?',
        confirmLabel: 'Delete Task',
        danger: true,
        onConfirm: () => {
          deleteFollowup(btn.dataset.fuDel);
          showToast('Follow-up deleted.', 'info');
          rerender();
        }
      });
    });
  });
}
