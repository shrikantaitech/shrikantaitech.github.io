import { iconSvg } from './icons.js';
import {
  deletePatientTreatment,
  deleteTreatmentCatalogueItem,
  getPatientById,
  getPatients,
  getPatientTreatments,
  getSettings,
  getTreatmentsCatalogue,
  savePatientTreatment,
  saveTreatmentCatalogueItem
} from './storage.js';
import {
  closeModal,
  escapeHtml,
  formatCurrency,
  formatDate,
  openConfirmDialog,
  openModal,
  showToast,
  todayISO
} from './utils.js';
import { openPatientProfileDrawer } from './patients.js';
import { renderToothSelectOptions } from './dental-chart.js';

const trtState = {
  tab: 'catalogue', // catalogue | patient-records
  search: '',
  statusFilter: 'All'
};

function openCatalogueItemModal(editingId = null, onSaved = null) {
  const existing = editingId ? getTreatmentsCatalogue().find((t) => t.id === editingId) : null;
  const currency = getSettings().defaultCurrency || 'INR';

  openModal({
    title: existing ? 'Edit Dental Treatment' : 'Add Dental Treatment',
    bodyHtml: `
      <form id="trtCatForm" class="form-grid" novalidate>
        <div class="form-field form-field-full">
          <label class="form-label" for="trtNameInput">Treatment Name *</label>
          <input id="trtNameInput" name="name" type="text" class="input" required placeholder="e.g., Zirconia Crown" value="${escapeHtml(existing?.name || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="trtCategoryInput">Category</label>
          <input id="trtCategoryInput" name="category" type="text" class="input" placeholder="e.g., Prosthodontics" value="${escapeHtml(existing?.category || 'General')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="trtFeeInput">Standard Fee (${escapeHtml(currency)})</label>
          <input id="trtFeeInput" name="defaultFee" type="number" min="0" step="50" class="input mono" value="${escapeHtml(existing?.defaultFee ?? 1000)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="trtDurInput">Typical Duration (Minutes)</label>
          <input id="trtDurInput" name="durationMins" type="number" min="5" max="240" class="input mono" value="${escapeHtml(existing?.durationMins ?? 30)}" />
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="trtDescInput">Clinical Description</label>
          <textarea id="trtDescInput" name="description" class="textarea" placeholder="Procedure summary and recall notes...">${escapeHtml(existing?.description || '')}</textarea>
        </div>
        <div id="trtCatError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="trtCatCancelBtn">Cancel</button>
      <button type="submit" form="trtCatForm" class="btn btn-primary">${existing ? 'Save Treatment' : 'Add to Catalogue'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#trtCatForm');
      const errEl = bodyEl.querySelector('#trtCatError');
      footerEl.querySelector('#trtCatCancelBtn')?.addEventListener('click', closeModal);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const res = saveTreatmentCatalogueItem(Object.fromEntries(new FormData(form).entries()), editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast(existing ? 'Treatment updated.' : 'Treatment added to catalogue.', 'success');
        if (typeof onSaved === 'function') onSaved();
      });
    }
  });
}

export function openPatientTreatmentModal(
  { editingId = null, prefillPatientId = '', prefillTooth = '', prefillStatus = '' } = {},
  onSaved = null
) {
  const patients = getPatients();
  if (!patients.length) {
    showToast('Add a patient before recording a treatment.', 'warning');
    return;
  }
  const catalogue = getTreatmentsCatalogue();
  const dentists = getSettings().dentists || [];
  const existing = editingId ? getPatientTreatments().find((t) => t.id === editingId) : null;

  const selPatient = existing?.patientId || prefillPatientId || patients[0].id;
  const selTreatment = existing?.treatmentName || catalogue[0]?.name || 'Dental cleaning';
  const selTooth = existing?.toothNumber ?? prefillTooth ?? '';
  const selStatus = existing?.status || prefillStatus || 'Planned';
  const defaultFee = existing?.fee ?? (catalogue.find((c) => c.name === selTreatment)?.defaultFee || 1200);

  openModal({
    title: existing ? 'Edit Patient Treatment' : 'Assign Treatment to Patient',
    bodyHtml: `
      <form id="patTrtForm" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="ptPatientSelect">Patient *</label>
          <select id="ptPatientSelect" name="patientId" class="select" required>
            ${patients.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === selPatient ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)})</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="ptToothSelect">Tooth / Arch Area (FDI)</label>
          <select id="ptToothSelect" name="toothNumber" class="select">
            ${renderToothSelectOptions(selTooth)}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="ptTreatmentSelect">Procedure *</label>
          <select id="ptTreatmentSelect" name="treatmentName" class="select" required>
            ${catalogue.map((c) => `<option value="${escapeHtml(c.name)}" data-fee="${c.defaultFee}" data-tid="${escapeHtml(c.id)}" ${c.name === selTreatment ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="ptDentistSelect">Dentist</label>
          <select id="ptDentistSelect" name="dentistName" class="select">
            ${dentists.map((d) => `<option value="${escapeHtml(d.name)}" ${d.name === existing?.dentistName ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="ptDateInput">Procedure Date</label>
          <input id="ptDateInput" name="date" type="date" class="input" value="${escapeHtml(existing?.date || todayISO())}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="ptStatusSelect">Treatment Status</label>
          <select id="ptStatusSelect" name="status" class="select">
            ${['Planned', 'In Progress', 'Completed'].map((st) => `<option value="${st}" ${selStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="ptFeeInput">Fee (INR)</label>
          <input id="ptFeeInput" name="fee" type="number" min="0" class="input mono" value="${escapeHtml(defaultFee)}" />
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="ptNotesInput">Clinical Procedure Notes</label>
          <textarea id="ptNotesInput" name="notes" class="textarea" placeholder="Tooth number, material used, post-op instructions...">${escapeHtml(existing?.notes || '')}</textarea>
        </div>
        <div id="ptFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="ptCancelBtn">Cancel</button>
      <button type="submit" form="patTrtForm" class="btn btn-primary">${existing ? 'Save Changes' : 'Record Treatment'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#patTrtForm');
      const trtSel = bodyEl.querySelector('#ptTreatmentSelect');
      const feeInp = bodyEl.querySelector('#ptFeeInput');
      const errEl = bodyEl.querySelector('#ptFormError');

      trtSel.addEventListener('change', () => {
        const opt = trtSel.selectedOptions[0];
        if (opt && opt.dataset.fee !== undefined) {
          feeInp.value = opt.dataset.fee;
        }
      });

      footerEl.querySelector('#ptCancelBtn')?.addEventListener('click', closeModal);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(form).entries());
        const opt = trtSel.selectedOptions[0];
        fd.treatmentId = opt?.dataset.tid || '';
        const res = savePatientTreatment(fd, editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast('Patient treatment record saved.', 'success');
        if (typeof onSaved === 'function') onSaved();
      });
    }
  });
}

function renderTreatmentStatusBadge(status) {
  if (status === 'Completed') return `<span class="status-label status-completed">${iconSvg('checkCircle', 12)}<span>Completed</span></span>`;
  if (status === 'In Progress') return `<span class="status-label status-due-today">${iconSvg('clock', 12)}<span>In Progress</span></span>`;
  return `<span class="status-label status-due-soon">${iconSvg('calendar', 12)}<span>Planned</span></span>`;
}

/**
 * Renders the Treatments Catalogue & Patient Treatment History module.
 * @param {HTMLElement} container
 */
export function renderTreatmentsView(container) {
  const catalogue = getTreatmentsCatalogue();
  const records = getPatientTreatments();
  const q = trtState.search.trim().toLowerCase();

  const filteredCatalogue = catalogue.filter((c) => {
    if (!q) return true;
    return `${c.name} ${c.category} ${c.description}`.toLowerCase().includes(q);
  });

  const filteredRecords = records.filter((r) => {
    const p = getPatientById(r.patientId);
    if (trtState.statusFilter !== 'All' && r.status !== trtState.statusFilter) return false;
    if (q) {
      return `${r.treatmentName} ${p?.fullName || ''} ${r.dentistName} ${r.notes}`.toLowerCase().includes(q);
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Treatments & Procedure Catalogue</h2>
        <p class="page-subheading">Manage standard clinic procedures, INR pricing, and track patient treatment plans</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="trtAddCatBtn">${iconSvg('plus', 16)}<span>Add Procedure</span></button>
        <button type="button" class="btn btn-primary" id="trtAssignPatBtn">${iconSvg('treatments', 16)}<span>Record Patient Treatment</span></button>
      </div>
    </div>

    <div class="toolbar">
      <div class="segmented-tabs" role="tablist">
        <button type="button" class="seg-tab ${trtState.tab === 'catalogue' ? 'active' : ''}" data-trt-tab="catalogue">
          <span>Treatment Catalogue</span>
          <span class="mono" style="opacity:0.75;">${catalogue.length}</span>
        </button>
        <button type="button" class="seg-tab ${trtState.tab === 'patient-records' ? 'active' : ''}" data-trt-tab="patient-records">
          <span>Patient Treatments</span>
          <span class="mono" style="opacity:0.75;">${records.length}</span>
        </button>
      </div>

      <div class="toolbar-group">
        <input type="search" id="trtSearchInput" class="input" placeholder="Search procedures or patients..." value="${escapeHtml(trtState.search)}" />
        ${
          trtState.tab === 'patient-records'
            ? `<select id="trtStatusFilter" class="select">
                <option value="All">All Statuses</option>
                <option value="Planned" ${trtState.statusFilter === 'Planned' ? 'selected' : ''}>Planned</option>
                <option value="In Progress" ${trtState.statusFilter === 'In Progress' ? 'selected' : ''}>In Progress</option>
                <option value="Completed" ${trtState.statusFilter === 'Completed' ? 'selected' : ''}>Completed</option>
              </select>`
            : ''
        }
      </div>
    </div>

    <div class="table-container">
      ${
        trtState.tab === 'catalogue'
          ? filteredCatalogue.length
            ? `<div class="table-scroll">
                <table class="data-table mobile-card-table">
                  <thead>
                    <tr>
                      <th>Procedure</th>
                      <th>Category</th>
                      <th>Duration</th>
                      <th class="num">Standard Fee</th>
                      <th class="num">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredCatalogue
                      .map(
                        (c) => `
                      <tr>
                        <td data-label="Procedure">
                          <div style="font-weight:700;">${escapeHtml(c.name)}</div>
                          <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(c.description || '—')}</div>
                        </td>
                        <td data-label="Category">${escapeHtml(c.category || 'General')}</td>
                        <td data-label="Duration" class="mono">${c.durationMins || 30} min</td>
                        <td data-label="Standard Fee" class="num mono" style="font-weight:700;">${escapeHtml(formatCurrency(c.defaultFee))}</td>
                        <td class="num" data-label="Actions">
                          <div class="table-row-actions">
                            <button type="button" class="icon-btn" title="Edit procedure" data-edit-cat="${escapeHtml(c.id)}">${iconSvg('edit', 15)}</button>
                            <button type="button" class="icon-btn" title="Delete procedure" data-del-cat="${escapeHtml(c.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
                          </div>
                        </td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<div class="empty-state"><div class="empty-state-title">No treatments match your search</div></div>`
          : filteredRecords.length
            ? `<div class="table-scroll">
                <table class="data-table mobile-card-table">
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Procedure</th>
                      <th>Date & Dentist</th>
                      <th class="num">Fee</th>
                      <th>Status</th>
                      <th class="num">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredRecords
                      .map((r) => {
                        const p = getPatientById(r.patientId);
                        return `
                          <tr>
                            <td data-label="Patient">
                              <button type="button" class="btn-ghost" data-trt-profile="${escapeHtml(r.patientId)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                                ${escapeHtml(p?.fullName || r.patientId)}
                              </button>
                              <div class="meta-inline"><span class="mono">${escapeHtml(r.patientId)}</span></div>
                            </td>
                            <td data-label="Procedure">
                              <div style="font-weight:600;">
                                ${r.toothNumber ? `<span class="mono" style="color:var(--primary);">#${escapeHtml(r.toothNumber)}</span> · ` : ''}${escapeHtml(r.treatmentName)}
                              </div>
                              ${r.notes ? `<div style="font-size:12px; color:var(--text-muted);">${escapeHtml(r.notes)}</div>` : ''}
                            </td>
                            <td data-label="Date & Dentist">
                              <div class="mono" style="font-size:13px;">${escapeHtml(formatDate(r.date))}</div>
                              <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(r.dentistName || '—')}</div>
                            </td>
                            <td data-label="Fee" class="num mono" style="font-weight:600;">${escapeHtml(formatCurrency(r.fee))}</td>
                            <td data-label="Status">${renderTreatmentStatusBadge(r.status)}</td>
                            <td class="num" data-label="Actions">
                              <div class="table-row-actions">
                                <button type="button" class="icon-btn" title="Edit treatment" data-edit-pt="${escapeHtml(r.id)}">${iconSvg('edit', 15)}</button>
                                <button type="button" class="icon-btn" title="Delete treatment" data-del-pt="${escapeHtml(r.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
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
                <div class="empty-state-icon">${iconSvg('treatments', 22)}</div>
                <div class="empty-state-title">No patient treatment records</div>
                <p class="empty-state-desc">Link procedures from the clinic catalogue to patient records.</p>
                <button type="button" class="btn btn-primary" id="trtEmptyAssignBtn">${iconSvg('plus', 15)}<span>Record Treatment</span></button>
              </div>`
      }
    </div>
  `;

  const rerender = () => renderTreatmentsView(container);

  container.querySelector('#trtAddCatBtn')?.addEventListener('click', () => openCatalogueItemModal(null, rerender));
  container.querySelector('#trtAssignPatBtn')?.addEventListener('click', () => openPatientTreatmentModal({}, rerender));
  container.querySelector('#trtEmptyAssignBtn')?.addEventListener('click', () => openPatientTreatmentModal({}, rerender));

  container.querySelectorAll('[data-trt-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      trtState.tab = btn.dataset.trtTab;
      rerender();
    });
  });

  container.querySelector('#trtSearchInput')?.addEventListener('input', (e) => {
    trtState.search = e.target.value;
    rerender();
    const inp = container.querySelector('#trtSearchInput');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  container.querySelector('#trtStatusFilter')?.addEventListener('change', (e) => {
    trtState.statusFilter = e.target.value;
    rerender();
  });

  container.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => openCatalogueItemModal(btn.dataset.editCat, rerender));
  });

  container.querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Procedure',
        message: 'Remove this treatment from the clinic catalogue?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          deleteTreatmentCatalogueItem(btn.dataset.delCat);
          showToast('Procedure deleted from catalogue.', 'info');
          rerender();
        }
      });
    });
  });

  container.querySelectorAll('[data-trt-profile]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.trtProfile, rerender));
  });

  container.querySelectorAll('[data-edit-pt]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientTreatmentModal({ editingId: btn.dataset.editPt }, rerender));
  });

  container.querySelectorAll('[data-del-pt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Patient Treatment',
        message: 'Delete this patient treatment history record?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          deletePatientTreatment(btn.dataset.delPt);
          showToast('Treatment record removed.', 'info');
          rerender();
        }
      });
    });
  });
}
