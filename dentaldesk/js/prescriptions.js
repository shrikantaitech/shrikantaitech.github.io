import { iconSvg } from './icons.js';
import {
  deleteClinicalRecord,
  getClinicalRecords,
  getPatientById,
  getPatients,
  getSettings,
  saveClinicalRecord
} from './storage.js';
import {
  closeModal,
  escapeHtml,
  formatDate,
  openConfirmDialog,
  openModal,
  showToast,
  todayISO
} from './utils.js';
import { openPatientProfileDrawer } from './patients.js';

const rxState = {
  search: '',
  filterStatus: 'All' // All | Finalized | Draft
};

export function openClinicalRecordModal({ editingId = null, prefillPatientId = '' } = {}, onSaved = null) {
  const patients = getPatients();
  if (!patients.length) {
    showToast('Add a patient before creating a prescription or clinical record.', 'warning');
    return;
  }

  const dentists = getSettings().dentists || [];
  const existing = editingId ? getClinicalRecords().find((r) => r.id === editingId) : null;
  const selPatientId = existing?.patientId || prefillPatientId || patients[0].id;
  const selPatient = getPatientById(selPatientId);

  openModal({
    title: existing ? `Clinical Record · ${existing.id}` : 'New Prescription & Clinical Record',
    wide: true,
    bodyHtml: `
      <form id="rxForm" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="rxPatientSelect">Patient *</label>
          <select id="rxPatientSelect" name="patientId" class="select" required>
            ${patients.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === selPatientId ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)})</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="rxDentistSelect">Prescribing Dentist *</label>
          <select id="rxDentistSelect" name="dentistName" class="select" required>
            ${dentists.map((d) => `<option value="${escapeHtml(d.name)}" ${d.name === (existing?.dentistName || selPatient?.dentistName) ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
          </select>
        </div>

        <div id="rxSafetyAlertContainer" class="form-field form-field-full"></div>

        <div class="form-field">
          <label class="form-label" for="rxDateInput">Visit Date *</label>
          <input id="rxDateInput" name="visitDate" type="date" class="input" required value="${escapeHtml(existing?.visitDate || todayISO())}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="rxFollowupInput">Follow-up Recommendation</label>
          <input id="rxFollowupInput" name="followUpRecommendation" type="text" class="input" placeholder="e.g., Review after 7 days for suture removal" value="${escapeHtml(existing?.followUpRecommendation || '')}" />
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="rxDiagnosisInput">Clinical Diagnosis / Chief Complaint *</label>
          <input id="rxDiagnosisInput" name="diagnosis" type="text" class="input" required placeholder="e.g., Acute apical periodontitis — Tooth #36" value="${escapeHtml(existing?.diagnosis || '')}" />
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="rxNotesInput">Clinical Treatment Notes</label>
          <textarea id="rxNotesInput" name="treatmentNotes" class="textarea" placeholder="Procedure performed, anesthesia, clinical findings...">${escapeHtml(existing?.treatmentNotes || '')}</textarea>
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="rxDetailsInput">Prescription Details (Medications, Dosage & Instructions) *</label>
          <textarea id="rxDetailsInput" name="prescriptionDetails" class="textarea" style="min-height:130px;" required placeholder="1. Medication name, strength, frequency, duration&#10;2. Post-care instructions...">${escapeHtml(existing?.prescriptionDetails || '')}</textarea>
        </div>

        <div class="form-field form-field-full" style="padding:12px 14px; border-radius:var(--radius-md); background:var(--bg-canvas); border:1px solid var(--border-hairline);">
          <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer; font-size:13px;">
            <input type="checkbox" id="rxFinalizeCheck" name="finalized" ${existing?.finalized ? 'checked' : ''} style="margin-top:3px;" />
            <span><strong>Finalize clinical record</strong> — Marks this note as clinician-reviewed. Drafts remain editable until finalized.</span>
          </label>
          <label id="rxConfirmWrap" style="display:${existing?.finalized ? 'flex' : 'none'}; align-items:flex-start; gap:10px; cursor:pointer; font-size:13px; margin-top:10px; padding-top:10px; border-top:1px solid var(--border-hairline); color:var(--text-primary);">
            <input type="checkbox" id="rxClinicianConfirmCheck" name="clinicianConfirmed" ${existing?.finalized ? 'checked' : ''} style="margin-top:3px;" />
            <span>I confirm the prescribing dentist has reviewed patient allergies, medical alerts, dosages, and clinical accuracy.</span>
          </label>
        </div>

        <div id="rxFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="rxCancelBtn">Cancel</button>
      <button type="submit" form="rxForm" class="btn btn-primary">${existing ? 'Save Clinical Record' : 'Save Prescription'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#rxForm');
      const patSelect = bodyEl.querySelector('#rxPatientSelect');
      const safetyBox = bodyEl.querySelector('#rxSafetyAlertContainer');
      const finalizeCheck = bodyEl.querySelector('#rxFinalizeCheck');
      const confirmWrap = bodyEl.querySelector('#rxConfirmWrap');
      const confirmCheck = bodyEl.querySelector('#rxClinicianConfirmCheck');
      const errEl = bodyEl.querySelector('#rxFormError');

      const updateSafetyAlert = () => {
        const p = getPatientById(patSelect.value);
        if (p && (p.medicalAlerts || (p.allergies && p.allergies !== 'None reported'))) {
          safetyBox.innerHTML = `
            <div class="clinical-alert-box">
              <strong>Clinical Safety Alert (${escapeHtml(p.fullName)}):</strong>
              ${p.allergies ? `Allergies: <strong>${escapeHtml(p.allergies)}</strong>` : ''}
              ${p.allergies && p.medicalAlerts ? ' · ' : ''}
              ${p.medicalAlerts ? `Medical Alerts: <strong>${escapeHtml(p.medicalAlerts)}</strong>` : ''}
            </div>
          `;
        } else {
          safetyBox.innerHTML = '';
        }
      };

      updateSafetyAlert();
      patSelect.addEventListener('change', updateSafetyAlert);

      finalizeCheck.addEventListener('change', () => {
        confirmWrap.style.display = finalizeCheck.checked ? 'flex' : 'none';
        if (!finalizeCheck.checked) confirmCheck.checked = false;
      });

      footerEl.querySelector('#rxCancelBtn')?.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const payload = Object.fromEntries(fd.entries());
        payload.finalized = finalizeCheck.checked;
        payload.clinicianConfirmed = confirmCheck.checked;
        const res = saveClinicalRecord(payload, editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast(res.record.finalized ? 'Clinical record finalized & saved.' : 'Clinical record saved as draft.', 'success');
        if (typeof onSaved === 'function') onSaved();
      });
    }
  });
}

function openPrescriptionPrintView(record) {
  const settings = getSettings();
  const patient = getPatientById(record.patientId);

  openModal({
    title: `Prescription Print View · ${record.id}`,
    wide: true,
    bodyHtml: `
      <div class="invoice-sheet">
        <div class="invoice-sheet-header">
          <div>
            <h3 style="font-size:20px;">${escapeHtml(settings.clinicName)}</h3>
            <div style="font-size:13px; color:var(--text-secondary); margin-top:4px;">${escapeHtml(settings.clinicAddress)}</div>
            <div style="font-size:13px; color:var(--text-secondary);">${escapeHtml(settings.clinicPhone)} · ${escapeHtml(settings.clinicEmail)}</div>
          </div>
          <div style="text-align:right;">
            <div class="mono" style="font-weight:700;">${escapeHtml(record.id)}</div>
            <div class="mono" style="font-size:13px; color:var(--text-secondary);">Date: ${escapeHtml(formatDate(record.visitDate))}</div>
            <div style="font-size:13px; font-weight:600; margin-top:2px;">${escapeHtml(record.dentistName)}</div>
          </div>
        </div>

        <div class="detail-kv-grid" style="margin-bottom:16px; padding-bottom:14px; border-bottom:1px solid var(--border-hairline);">
          <div>
            <div class="detail-kv-label">Patient</div>
            <div class="detail-kv-value">${escapeHtml(patient?.fullName || record.patientId)} <span class="mono" style="font-weight:400;">(${escapeHtml(record.patientId)})</span></div>
          </div>
          <div>
            <div class="detail-kv-label">Allergies / Alerts</div>
            <div class="detail-kv-value">${escapeHtml([patient?.allergies, patient?.medicalAlerts].filter(Boolean).join(' · ') || 'None reported')}</div>
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <div class="detail-kv-label">Diagnosis</div>
          <div style="font-size:14px; font-weight:600; margin-top:3px;">${escapeHtml(record.diagnosis)}</div>
        </div>

        ${
          record.treatmentNotes
            ? `<div style="margin-bottom:14px;">
                <div class="detail-kv-label">Treatment Notes</div>
                <div style="font-size:14px; margin-top:3px;">${escapeHtml(record.treatmentNotes)}</div>
              </div>`
            : ''
        }

        <div style="margin-bottom:14px; padding:14px; border-radius:var(--radius-md); background:var(--bg-canvas); border:1px solid var(--border-hairline);">
          <div class="detail-kv-label" style="font-weight:700; color:var(--text-primary);">Rx / Prescription</div>
          <pre style="font-family:var(--font-body); white-space:pre-wrap; margin:8px 0 0; font-size:14px; line-height:1.6;">${escapeHtml(record.prescriptionDetails)}</pre>
        </div>

        ${
          record.followUpRecommendation
            ? `<div style="font-size:13px; color:var(--text-secondary);"><strong>Follow-up Recommendation:</strong> ${escapeHtml(record.followUpRecommendation)}</div>`
            : ''
        }

        <div style="margin-top:24px; padding-top:12px; border-top:1px dashed var(--border-strong); display:flex; justify-content:space-between; font-size:12px; color:var(--text-muted);">
          <span>Status: ${record.finalized ? `Reviewed & Confirmed by ${escapeHtml(record.confirmedBy || record.dentistName)}` : 'Draft (Pending Clinician Confirmation)'}</span>
          <span>Local record summary — verify before clinical dispensing</span>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="rxPrintCloseBtn">Close</button>
      <button type="button" class="btn btn-primary" id="rxPrintActionBtn">${iconSvg('printer', 15)}<span>Print / Save PDF</span></button>
    `,
    onMount: (_, footerEl) => {
      footerEl.querySelector('#rxPrintCloseBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#rxPrintActionBtn')?.addEventListener('click', () => window.print());
    }
  });
}

/**
 * Renders Prescriptions & Clinical Records module.
 * @param {HTMLElement} container
 */
export function renderPrescriptionsView(container) {
  const all = getClinicalRecords();
  const q = rxState.search.trim().toLowerCase();

  const filtered = all.filter((r) => {
    const p = getPatientById(r.patientId);
    if (rxState.filterStatus === 'Finalized' && !r.finalized) return false;
    if (rxState.filterStatus === 'Draft' && r.finalized) return false;
    if (q) {
      const hay = `${r.id} ${p?.fullName || ''} ${r.diagnosis} ${r.prescriptionDetails} ${r.dentistName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => b.visitDate.localeCompare(a.visitDate));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Prescriptions & Clinical Records</h2>
        <p class="page-subheading">Visit diagnosis, treatment notes, and prescription documentation with clinician confirmation step</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="rxNewBtn">${iconSvg('plus', 16)}<span>New Clinical Record</span></button>
      </div>
    </div>

    <div class="alert-banner alert-banner-warning" role="note">
      <div style="display:flex; align-items:flex-start; gap:10px; font-size:13px;">
        ${iconSvg('shield', 18)}
        <span><strong>Basic Record Management Notice:</strong> Prescriptions and clinical notes are stored unencrypted in this browser for frontend evaluation until a secured clinical backend and e-prescribing workflow is connected.</span>
      </div>
    </div>

    <div class="toolbar">
      <div class="segmented-tabs">
        ${['All', 'Finalized', 'Draft']
          .map(
            (st) => `
          <button type="button" class="seg-tab ${rxState.filterStatus === st ? 'active' : ''}" data-rx-filter="${st}">
            ${st === 'All' ? 'All Records' : st}
          </button>
        `
          )
          .join('')}
      </div>

      <div class="toolbar-group">
        <input type="search" id="rxSearchInput" class="input" placeholder="Search patient, diagnosis, medication..." value="${escapeHtml(rxState.search)}" />
      </div>
    </div>

    <div class="table-container">
      ${
        filtered.length
          ? `<div class="table-scroll">
              <table class="data-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Visit & Patient</th>
                    <th>Diagnosis & Notes</th>
                    <th>Prescription Summary</th>
                    <th>Review Status</th>
                    <th class="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((r) => {
                      const p = getPatientById(r.patientId);
                      return `
                        <tr>
                          <td data-label="Visit">
                            <button type="button" class="btn-ghost" data-rx-profile="${escapeHtml(r.patientId)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                              ${escapeHtml(p?.fullName || r.patientId)}
                            </button>
                            <div class="meta-inline">
                              <span class="mono">${escapeHtml(formatDate(r.visitDate))}</span>
                              <span class="meta-sep">·</span>
                              <span>${escapeHtml(r.dentistName)}</span>
                            </div>
                          </td>
                          <td data-label="Diagnosis">
                            <div style="font-weight:600;">${escapeHtml(r.diagnosis)}</div>
                            ${r.followUpRecommendation ? `<div style="font-size:12px; color:var(--text-muted);">Next: ${escapeHtml(r.followUpRecommendation)}</div>` : ''}
                          </td>
                          <td data-label="Prescription">
                            <div style="font-size:13px; max-width:340px; white-space:pre-line; color:var(--text-secondary);">${escapeHtml(r.prescriptionDetails.slice(0, 140))}${r.prescriptionDetails.length > 140 ? '…' : ''}</div>
                          </td>
                          <td data-label="Status">
                            ${
                              r.finalized
                                ? `<span class="status-label status-completed">${iconSvg('checkCircle', 12)}<span>Finalized</span></span>`
                                : `<span class="status-label status-due-today">${iconSvg('clock', 12)}<span>Draft</span></span>`
                            }
                          </td>
                          <td class="num" data-label="Actions">
                            <div class="table-row-actions">
                              <button type="button" class="btn btn-sm btn-secondary" data-rx-print="${escapeHtml(r.id)}">${iconSvg('printer', 14)}<span>Print / PDF</span></button>
                              <button type="button" class="icon-btn" title="Edit record" data-rx-edit="${escapeHtml(r.id)}">${iconSvg('edit', 15)}</button>
                              <button type="button" class="icon-btn" title="Delete record" data-rx-del="${escapeHtml(r.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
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
              <div class="empty-state-icon">${iconSvg('prescriptions', 22)}</div>
              <div class="empty-state-title">No clinical records found</div>
              <p class="empty-state-desc">Create a visit diagnosis and prescription record for a patient.</p>
              <button type="button" class="btn btn-primary" id="rxEmptyNewBtn">${iconSvg('plus', 15)}<span>New Clinical Record</span></button>
            </div>`
      }
    </div>
  `;

  const rerender = () => renderPrescriptionsView(container);

  container.querySelector('#rxNewBtn')?.addEventListener('click', () => openClinicalRecordModal({}, rerender));
  container.querySelector('#rxEmptyNewBtn')?.addEventListener('click', () => openClinicalRecordModal({}, rerender));

  container.querySelectorAll('[data-rx-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rxState.filterStatus = btn.dataset.rxFilter;
      rerender();
    });
  });

  container.querySelector('#rxSearchInput')?.addEventListener('input', (e) => {
    rxState.search = e.target.value;
    rerender();
    const inp = container.querySelector('#rxSearchInput');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  container.querySelectorAll('[data-rx-profile]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.rxProfile, rerender));
  });

  container.querySelectorAll('[data-rx-print]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = getClinicalRecords().find((r) => r.id === btn.dataset.rxPrint);
      if (rec) openPrescriptionPrintView(rec);
    });
  });

  container.querySelectorAll('[data-rx-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openClinicalRecordModal({ editingId: btn.dataset.rxEdit }, rerender));
  });

  container.querySelectorAll('[data-rx-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Clinical Record',
        message: 'Permanently delete this clinical record and prescription entry?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          deleteClinicalRecord(btn.dataset.rxDel);
          showToast('Clinical record deleted.', 'info');
          rerender();
        }
      });
    });
  });
}
