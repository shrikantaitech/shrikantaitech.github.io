import { iconSvg } from './icons.js';
import {
  addPatientRecallNote,
  allocatePatientId,
  clearAddPatientDraft,
  CONTACT_METHODS,
  deletePatient,
  getAddPatientDraft,
  getAppointments,
  getClinicalRecords,
  getFollowups,
  getInvoices,
  getPatientById,
  getPatients,
  getPatientTreatments,
  getSettings,
  importPatientsBulk,
  markPatientContacted,
  markPatientRecallCompleted,
  PATIENT_STATUSES,
  reschedulePatientRecall,
  saveAddPatientDraft,
  saveFollowup,
  savePatient,
  savePatientTreatment,
  TREATMENT_TYPES,
  validateAndNormalizeCsvPatientRows
} from './storage.js';
import {
  calculateNextRecallDate,
  evaluatePatientRecall,
  formatIntervalLabel,
  RECALL_INTERVAL_OPTIONS,
  RECALL_STATUS,
  renderRecallStatusLabel,
  renderRecallTemplate
} from './recall-engine.js';
import {
  addDays,
  buildWhatsAppUrl,
  closeDrawer,
  closeModal,
  copyToClipboard,
  debounce,
  downloadCSV,
  escapeHtml,
  formatCurrency,
  formatDate,
  formatTime12h,
  openConfirmDialog,
  openDrawer,
  openModal,
  parseCSV,
  sanitizePhoneForTel,
  showToast,
  todayISO
} from './utils.js';
import {
  buildPatientQrPayload,
  downloadPatientQrPng,
  openPatientQrPassModal,
  openPatientQrScannerModal,
  renderPatientQrToCanvas
} from './qr.js';
import {
  buildPatientDentalPlanModel,
  mountVisualTreatmentPlan,
  renderVisualTreatmentPlanHtml
} from './dental-chart.js';
import { openPatientTreatmentModal } from './treatments.js';

const viewState = {
  search: '',
  treatment: 'All',
  recallStatus: 'All',
  sortBy: 'recallAsc',
  page: 1,
  pageSize: 10
};

let activeDrawerTab = 'overview';
let activeArchState = { patientId: '', tooth: undefined, filter: /** @type {'all'|'existing'|'proposed'} */ ('all') };

export function setPatientsFilterPatch(patch) {
  Object.assign(viewState, patch);
  if (patch.search !== undefined || patch.treatment !== undefined || patch.recallStatus !== undefined) {
    viewState.page = 1;
  }
}

function hasDraftContent(data) {
  if (!data) return false;
  const textKeys = ['fullName', 'mobile', 'email', 'dob', 'gender', 'address', 'medicalAlerts', 'allergies', 'clinicalNotes'];
  return textKeys.some((k) => Boolean(String(data[k] || '').trim()));
}

export function openPatientFormModal(editingId = null, onSaved = null) {
  const settings = getSettings();
  const existing = editingId ? getPatientById(editingId) : null;
  const savedDraft = !existing ? getAddPatientDraft() : null;
  const seed = existing || savedDraft?.data || null;

  const generatedId = existing ? existing.id : allocatePatientId();
  const dentists = settings.dentists || [];
  const defaultInterval = seed?.recallInterval || settings.defaultRecallInterval || '6m';
  const defaultLastVisit = seed?.lastVisitDate || todayISO();
  const defaultNextRecall =
    seed?.nextRecallDate ||
    calculateNextRecallDate(defaultLastVisit, defaultInterval, seed?.customIntervalDays || 90);

  const dentistOptions = dentists
    .map((d) => `<option value="${escapeHtml(d.name)}" ${seed?.dentistName === d.name ? 'selected' : ''}>${escapeHtml(d.name)}</option>`)
    .join('');

  const treatmentOptions = TREATMENT_TYPES.map(
    (t) => `<option value="${escapeHtml(t)}" ${seed?.treatmentType === t ? 'selected' : ''}>${escapeHtml(t)}</option>`
  ).join('');

  const intervalOptions = RECALL_INTERVAL_OPTIONS.map(
    (o) => `<option value="${o.value}" ${defaultInterval === o.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`
  ).join('');

  const contactOptions = CONTACT_METHODS.map(
    (m) => `<option value="${escapeHtml(m)}" ${seed?.preferredContactMethod === m ? 'selected' : ''}>${escapeHtml(m)}</option>`
  ).join('');

  const statusOptions = PATIENT_STATUSES.map(
    (s) => `<option value="${escapeHtml(s)}" ${(seed?.patientStatus || 'Active') === s ? 'selected' : ''}>${escapeHtml(s)}</option>`
  ).join('');

  let isSubmitted = false;
  let skipDraftSaveOnClose = false;
  let isDirty = Boolean(savedDraft);

  const draftTimeLabel = savedDraft?.savedAt
    ? new Date(savedDraft.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  openModal({
    title: existing ? `Edit Patient · ${existing.id}` : 'Add New Patient',
    wide: true,
    bodyHtml: `
      ${
        savedDraft
          ? `<div class="alert-banner alert-banner-info" id="patientDraftBanner" style="margin-bottom:14px; padding:10px 14px;">
              <div style="display:flex; align-items:center; gap:8px; font-size:13px;">
                ${iconSvg('info', 16)}
                <span><strong>Resumed unsaved draft</strong>${draftTimeLabel ? ` (saved ${escapeHtml(draftTimeLabel)})` : ''}</span>
              </div>
              <button type="button" class="btn btn-sm btn-secondary" id="discardPatientDraftBtn">Discard Draft</button>
            </div>`
          : ''
      }
      <form id="patientForm" class="form-grid" novalidate>
        <div class="form-field form-field-full" style="padding-bottom:6px; border-bottom:1px solid var(--border-hairline);">
          <strong style="font-size:13px; color:var(--text-primary);">General & Contact Details</strong>
        </div>

        <div class="form-field">
          <label class="form-label" for="patIdInput">Patient ID</label>
          <input id="patIdInput" name="id" type="text" class="input mono" value="${escapeHtml(generatedId)}" readonly />
          <span class="form-hint">Auto-generated unique clinic ID</span>
        </div>

        <div class="form-field">
          <label class="form-label" for="patStatusInput">Patient Status</label>
          <select id="patStatusInput" name="patientStatus" class="select">${statusOptions}</select>
        </div>

        <div class="form-field">
          <label class="form-label" for="patNameInput">Full Name *</label>
          <input id="patNameInput" name="fullName" type="text" class="input" required placeholder="e.g., Aarav Sharma" value="${escapeHtml(seed?.fullName || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="patMobileInput">Mobile Number *</label>
          <input id="patMobileInput" name="mobile" type="tel" class="input" required placeholder="e.g., +91 98201 34011" value="${escapeHtml(seed?.mobile || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="patEmailInput">Email</label>
          <input id="patEmailInput" name="email" type="email" class="input" placeholder="patient@example.com" value="${escapeHtml(seed?.email || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="patMethodInput">Preferred Contact Method</label>
          <select id="patMethodInput" name="preferredContactMethod" class="select">${contactOptions}</select>
        </div>

        <div class="form-field">
          <label class="form-label" for="patDobInput">Date of Birth</label>
          <input id="patDobInput" name="dob" type="date" class="input" value="${escapeHtml(seed?.dob || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="patGenderInput">Gender (Optional)</label>
          <select id="patGenderInput" name="gender" class="select">
            <option value="">Prefer not to say</option>
            <option value="Female" ${seed?.gender === 'Female' ? 'selected' : ''}>Female</option>
            <option value="Male" ${seed?.gender === 'Male' ? 'selected' : ''}>Male</option>
            <option value="Other" ${seed?.gender === 'Other' ? 'selected' : ''}>Other</option>
          </select>
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="patAddressInput">Address / Locality</label>
          <input id="patAddressInput" name="address" type="text" class="input" placeholder="e.g., Kothrud, Pune 411038" value="${escapeHtml(seed?.address || '')}" />
        </div>

        <div class="form-field form-field-full" style="padding:10px 0 4px; border-bottom:1px solid var(--border-hairline);">
          <strong style="font-size:13px; color:var(--text-primary);">Care Schedule & Recall Plan</strong>
        </div>

        <div class="form-field">
          <label class="form-label" for="patTreatmentInput">Primary Treatment Type</label>
          <select id="patTreatmentInput" name="treatmentType" class="select">${treatmentOptions}</select>
        </div>

        <div class="form-field">
          <label class="form-label" for="patDentistInput">Assigned Dentist</label>
          <select id="patDentistInput" name="dentistName" class="select">
            ${dentistOptions || '<option value="Dr. Shrikant Deshmukh">Dr. Shrikant Deshmukh</option>'}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="patLastVisitInput">Last Visit Date</label>
          <input id="patLastVisitInput" name="lastVisitDate" type="date" class="input" value="${escapeHtml(defaultLastVisit)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="patIntervalInput">Recall Interval</label>
          <select id="patIntervalInput" name="recallInterval" class="select">${intervalOptions}</select>
        </div>

        <div class="form-field" id="customDaysField" style="${defaultInterval === 'custom' ? '' : 'display:none;'}">
          <label class="form-label" for="patCustomDaysInput">Custom Interval (Days)</label>
          <input id="patCustomDaysInput" name="customIntervalDays" type="number" min="1" max="730" class="input" value="${escapeHtml(seed?.customIntervalDays || 90)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="patNextRecallInput">Next Recall Target Date *</label>
          <input id="patNextRecallInput" name="nextRecallDate" type="date" class="input" required value="${escapeHtml(defaultNextRecall)}" />
          <span class="form-hint">Recall target only — separate from confirmed appointments</span>
        </div>

        <div class="form-field form-field-full" style="padding:12px 14px; border-radius:var(--radius-md); background:var(--bg-canvas); border:1px solid var(--border-hairline);">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
            <strong style="font-size:13px; color:var(--text-primary);">Sensitive Clinical Alerts & Notes</strong>
            <span style="font-size:12px; color:var(--text-muted);">Separated from contact info · Stored locally</span>
          </div>
          <div class="form-grid">
            <div class="form-field">
              <label class="form-label" for="patAllergiesInput">Allergies</label>
              <input id="patAllergiesInput" name="allergies" type="text" class="input" placeholder="e.g., Penicillin, Latex, None reported" value="${escapeHtml(seed?.allergies || '')}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="patAlertsInput">Medical Alerts</label>
              <input id="patAlertsInput" name="medicalAlerts" type="text" class="input" placeholder="e.g., Diabetes, Hypertension, Anticoagulants" value="${escapeHtml(seed?.medicalAlerts || '')}" />
            </div>
            <div class="form-field form-field-full">
              <label class="form-label" for="patNotesInput">Clinical Notes</label>
              <textarea id="patNotesInput" name="clinicalNotes" class="textarea" placeholder="Observations, hygiene reminders, tooth numbers, scheduling preferences...">${escapeHtml(seed?.clinicalNotes || '')}</textarea>
            </div>
          </div>
        </div>

        <div id="patientFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="patFormCancelBtn">Cancel</button>
      <button type="submit" form="patientForm" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Patient'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#patientForm');
      const lastVisitEl = bodyEl.querySelector('#patLastVisitInput');
      const intervalEl = bodyEl.querySelector('#patIntervalInput');
      const customField = bodyEl.querySelector('#customDaysField');
      const customDaysEl = bodyEl.querySelector('#patCustomDaysInput');
      const nextRecallEl = bodyEl.querySelector('#patNextRecallInput');
      const errorEl = bodyEl.querySelector('#patientFormError');

      const readFormObject = () => Object.fromEntries(new FormData(form).entries());

      const persistDraft = () => {
        if (existing || isSubmitted || skipDraftSaveOnClose) return;
        const payload = readFormObject();
        if (isDirty || hasDraftContent(payload)) {
          saveAddPatientDraft(payload);
        }
      };

      const debouncedPersistDraft = debounce(persistDraft, 150);

      const recalcDate = () => {
        const isCustom = intervalEl.value === 'custom';
        customField.style.display = isCustom ? '' : 'none';
        nextRecallEl.value = calculateNextRecallDate(lastVisitEl.value, intervalEl.value, customDaysEl.value);
      };

      lastVisitEl.addEventListener('change', recalcDate);
      intervalEl.addEventListener('change', recalcDate);
      customDaysEl.addEventListener('input', recalcDate);

      if (!existing) {
        const markDirtyAndSave = () => {
          isDirty = true;
          debouncedPersistDraft();
        };
        form.addEventListener('input', markDirtyAndSave);
        form.addEventListener('change', markDirtyAndSave);

        bodyEl.querySelector('#discardPatientDraftBtn')?.addEventListener('click', () => {
          skipDraftSaveOnClose = true;
          isDirty = false;
          clearAddPatientDraft();
          closeModal();
          showToast('Saved patient draft discarded.', 'info');
          openPatientFormModal(null, onSaved);
        });
      }

      footerEl.querySelector('#patFormCancelBtn')?.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const payload = readFormObject();
        const res = savePatient(payload, editingId);
        if (!res.ok) {
          errorEl.textContent = res.error;
          errorEl.hidden = false;
          return;
        }
        isSubmitted = true;
        if (!existing) clearAddPatientDraft();
        closeModal();
        showToast(existing ? `Updated ${res.patient.fullName}` : `Added ${res.patient.fullName} (${res.patient.id})`, 'success');
        if (typeof onSaved === 'function') onSaved(res.patient);
      });
    },
    onBeforeClose: (bodyEl) => {
      if (existing || isSubmitted || skipDraftSaveOnClose) return;
      const form = bodyEl.querySelector('#patientForm');
      if (!form) return;
      const payload = Object.fromEntries(new FormData(form).entries());
      if (isDirty || hasDraftContent(payload)) {
        saveAddPatientDraft(payload);
        showToast('Draft kept until you lock or reload this page.', 'info');
      } else {
        clearAddPatientDraft();
      }
    }
  });
}

export function openWhatsAppModalForPatient(patientId, onDone = null) {
  const patient = getPatientById(patientId);
  if (!patient) return;
  const settings = getSettings();
  const templates = settings.templates || [];
  const defaultByLang = templates.find((t) => t.language === settings.language) || templates.find((t) => t.id === settings.activeTemplateId) || templates[0];
  const initialMsg = renderRecallTemplate(defaultByLang?.body || '', patient, settings);

  openModal({
    title: `Manual WhatsApp Outreach · ${patient.fullName}`,
    bodyHtml: `
      <div class="alert-banner alert-banner-info" style="margin-bottom:14px; padding:10px 14px;">
        <div style="display:flex; align-items:flex-start; gap:8px; font-size:13px;">
          ${iconSvg('info', 16)}
          <span>Messages are prepared for manual sending. Recall Radar does not automatically send WhatsApp messages.</span>
        </div>
      </div>

      <div class="form-grid">
        <div class="form-field form-field-full">
          <label class="form-label" for="waTemplateSelect">Template (English / हिन्दी / मराठी)</label>
          <select id="waTemplateSelect" class="select">
            ${templates.map((t) => `<option value="${escapeHtml(t.id)}" ${t.id === defaultByLang?.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="waMessageBody">Personalized Message Preview</label>
          <textarea id="waMessageBody" class="textarea" style="min-height:175px;">${escapeHtml(initialMsg)}</textarea>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="waOutcomeSelect">Contact Outcome (when logging)</label>
          <select id="waOutcomeSelect" class="select">
            <option value="WhatsApp Message Sent">WhatsApp Message Sent</option>
            <option value="Confirmed Interest">Confirmed Interest</option>
            <option value="Callback Requested">Callback Requested</option>
            <option value="No Answer / Deferred">No Answer / Deferred</option>
          </select>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="waCopyBtn">${iconSvg('copy', 15)}<span>Copy Message</span></button>
      <a id="waOpenLink" href="${escapeHtml(buildWhatsAppUrl(patient.mobile, initialMsg))}" target="_blank" rel="noopener noreferrer" class="btn btn-accent">
        ${iconSvg('external', 15)}<span>Open WhatsApp</span>
      </a>
      <button type="button" class="btn btn-primary" id="waMarkContactedBtn">${iconSvg('check', 15)}<span>Log Contacted</span></button>
    `,
    onMount: (bodyEl, footerEl) => {
      const tplSelect = bodyEl.querySelector('#waTemplateSelect');
      const msgArea = bodyEl.querySelector('#waMessageBody');
      const outcomeSel = bodyEl.querySelector('#waOutcomeSelect');
      const openLink = footerEl.querySelector('#waOpenLink');

      const syncLink = () => {
        openLink.setAttribute('href', buildWhatsAppUrl(patient.mobile, msgArea.value));
      };

      tplSelect.addEventListener('change', () => {
        const chosen = templates.find((t) => t.id === tplSelect.value);
        if (chosen) {
          msgArea.value = renderRecallTemplate(chosen.body, patient, settings);
          syncLink();
        }
      });

      msgArea.addEventListener('input', syncLink);

      footerEl.querySelector('#waCopyBtn')?.addEventListener('click', async () => {
        const ok = await copyToClipboard(msgArea.value);
        showToast(ok ? 'Recall message copied to clipboard' : 'Could not copy message', ok ? 'success' : 'error');
      });

      footerEl.querySelector('#waMarkContactedBtn')?.addEventListener('click', () => {
        const outcome = outcomeSel?.value || 'WhatsApp Message Sent';
        markPatientContacted(patient.id, {
          channel: 'WhatsApp',
          outcome,
          note: `WhatsApp outreach prepared & logged (${outcome}).`
        });
        closeModal();
        showToast(`${patient.fullName} logged as Contacted (recall remains open until completed).`, 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

export function openCompleteRecallModal(patientId, onDone = null) {
  const patient = getPatientById(patientId);
  if (!patient) return;
  const today = todayISO();
  const nextAuto = calculateNextRecallDate(today, patient.recallInterval, patient.customIntervalDays);

  openModal({
    title: `Complete Recall · ${patient.fullName}`,
    bodyHtml: `
      <form id="completeRecallForm" class="form-grid">
        <div class="form-field">
          <label class="form-label" for="compDateInput">Completion Date</label>
          <input id="compDateInput" name="completionDate" type="date" class="input" value="${today}" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="compNextDateInput">Next Cycle Recall Date</label>
          <input id="compNextDateInput" name="nextRecallDate" type="date" class="input" value="${nextAuto}" required />
          <span class="form-hint">Based on ${escapeHtml(formatIntervalLabel(patient.recallInterval, patient.customIntervalDays))}</span>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="compNoteInput">Visit / Outcome Notes</label>
          <textarea id="compNoteInput" name="note" class="textarea" placeholder="Treatment performed, patient feedback, next exam observations..."></textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="compCancelBtn">Cancel</button>
      <button type="submit" form="completeRecallForm" class="btn btn-primary">${iconSvg('checkCircle', 15)}<span>Mark Recall Completed</span></button>
    `,
    onMount: (bodyEl, footerEl) => {
      const compDateEl = bodyEl.querySelector('#compDateInput');
      const nextDateEl = bodyEl.querySelector('#compNextDateInput');
      compDateEl.addEventListener('change', () => {
        nextDateEl.value = calculateNextRecallDate(compDateEl.value, patient.recallInterval, patient.customIntervalDays);
      });
      footerEl.querySelector('#compCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#completeRecallForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        markPatientRecallCompleted(patient.id, {
          completionDate: String(fd.get('completionDate')),
          nextRecallDate: String(fd.get('nextRecallDate')),
          note: String(fd.get('note') || '')
        });
        closeModal();
        showToast(`Recall completed for ${patient.fullName}.`, 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

export function openRescheduleRecallModal(patientId, onDone = null) {
  const patient = getPatientById(patientId);
  if (!patient) return;

  openModal({
    title: `Reschedule Recall · ${patient.fullName}`,
    bodyHtml: `
      <form id="reschedForm" class="form-grid">
        <div class="form-field form-field-full">
          <label class="form-label" for="reschedDateInput">New Recall Target Date</label>
          <input id="reschedDateInput" name="newDate" type="date" class="input" value="${escapeHtml(patient.nextRecallDate || todayISO())}" required />
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="reschedNoteInput">Reason / Reschedule Note</label>
          <textarea id="reschedNoteInput" name="note" class="textarea" placeholder="Patient requested next month, travelling, etc."></textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="reschedCancelBtn">Cancel</button>
      <button type="submit" form="reschedForm" class="btn btn-primary">Save New Recall Date</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#reschedCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#reschedForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        reschedulePatientRecall(patient.id, String(fd.get('newDate')), String(fd.get('note') || ''));
        closeModal();
        showToast(`Recall rescheduled for ${patient.fullName}.`, 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

export function openQuickFollowupForPatient(patientId, onDone = null) {
  const patient = getPatientById(patientId);
  if (!patient) return;

  openModal({
    title: `Schedule Follow-up · ${patient.fullName}`,
    bodyHtml: `
      <form id="quickFuForm" class="form-grid">
        <div class="form-field">
          <label class="form-label" for="qfuDate">Follow-up Date</label>
          <input id="qfuDate" name="dueDate" type="date" class="input" value="${addDays(todayISO(), 1)}" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="qfuPriority">Priority</label>
          <select id="qfuPriority" name="priority" class="select">
            <option value="High">High</option>
            <option value="Medium" selected>Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="qfuReason">Follow-up Reason</label>
          <input id="qfuReason" name="reason" type="text" class="input" required value="Recall follow-up for ${escapeHtml(patient.treatmentType)}" />
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="qfuNotes">Notes</label>
          <textarea id="qfuNotes" name="notes" class="textarea" placeholder="Optional instructions for front-desk staff..."></textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="qfuCancelBtn">Cancel</button>
      <button type="submit" form="quickFuForm" class="btn btn-primary">Create Follow-up</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#qfuCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#quickFuForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const res = saveFollowup({
          patientId: patient.id,
          dueDate: String(fd.get('dueDate')),
          priority: String(fd.get('priority')),
          reason: String(fd.get('reason')),
          notes: String(fd.get('notes') || ''),
          status: 'Pending'
        });
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        closeModal();
        showToast(`Follow-up task added for ${patient.fullName}.`, 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

export function openPatientProfileDrawer(patientId, onRefresh = null) {
  const patient = getPatientById(patientId);
  if (!patient) return;

  const evalRes = evaluatePatientRecall(patient);
  const followups = getFollowups().filter((f) => f.patientId === patient.id);
  const appointments = getAppointments().filter((a) => a.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date));
  const treatments = getPatientTreatments().filter((t) => t.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date));
  const invoices = getInvoices().filter((inv) => inv.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date));
  const rxRecords = getClinicalRecords().filter((r) => r.patientId === patient.id).sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  const history = patient.recallHistory || [];
  const telHref = sanitizePhoneForTel(patient.mobile);

  const hasAlerts = Boolean(patient.medicalAlerts || (patient.allergies && patient.allergies !== 'None reported'));
  const dentalPlanModel = buildPatientDentalPlanModel(patient, treatments, rxRecords);

  if (activeArchState.patientId !== patient.id) {
    activeArchState = {
      patientId: patient.id,
      tooth: dentalPlanModel.defaultSelectedTooth,
      filter: 'all'
    };
  }

  let tabBody = '';
  if (activeDrawerTab === 'overview') {
    tabBody = `
      ${
        hasAlerts
          ? `<div class="clinical-alert-box">
              <strong>Clinical Alerts & Allergies:</strong>
              ${patient.allergies ? `<div>Allergies: <strong>${escapeHtml(patient.allergies)}</strong></div>` : ''}
              ${patient.medicalAlerts ? `<div>Medical Alerts: <strong>${escapeHtml(patient.medicalAlerts)}</strong></div>` : ''}
            </div>`
          : ''
      }

      <div class="drawer-section" style="border-top:none; padding-top:0;">
        <h3 class="drawer-section-title">Contact & Demographics</h3>
        <div class="detail-kv-grid">
          <div>
            <div class="detail-kv-label">Mobile</div>
            <div class="detail-kv-value mono">${escapeHtml(patient.mobile)}</div>
          </div>
          <div>
            <div class="detail-kv-label">Email</div>
            <div class="detail-kv-value">${escapeHtml(patient.email || '—')}</div>
          </div>
          <div>
            <div class="detail-kv-label">Preferred Contact</div>
            <div class="detail-kv-value">${escapeHtml(patient.preferredContactMethod)}</div>
          </div>
          <div>
            <div class="detail-kv-label">Date of Birth / Gender</div>
            <div class="detail-kv-value mono">${escapeHtml(patient.dob ? formatDate(patient.dob) : '—')} · ${escapeHtml(patient.gender || '—')}</div>
          </div>
          <div style="grid-column:1 / -1;">
            <div class="detail-kv-label">Address</div>
            <div class="detail-kv-value" style="font-weight:500;">${escapeHtml(patient.address || '—')}</div>
          </div>
        </div>
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">Care & Recall Summary</h3>
        <div class="detail-kv-grid">
          <div>
            <div class="detail-kv-label">Assigned Dentist</div>
            <div class="detail-kv-value">${escapeHtml(patient.dentistName || '—')}</div>
          </div>
          <div>
            <div class="detail-kv-label">Recall Interval</div>
            <div class="detail-kv-value">${escapeHtml(formatIntervalLabel(patient.recallInterval, patient.customIntervalDays))}</div>
          </div>
          <div>
            <div class="detail-kv-label">Last Visit</div>
            <div class="detail-kv-value mono">${escapeHtml(formatDate(patient.lastVisitDate))}</div>
          </div>
          <div>
            <div class="detail-kv-label">Registered</div>
            <div class="detail-kv-value mono">${escapeHtml(formatDate(patient.registrationDate || patient.createdAt))}</div>
          </div>
        </div>
        ${
          patient.clinicalNotes
            ? `<div class="clinical-notes-box" style="margin-top:12px;">
                <div class="detail-kv-label">Clinical Notes (Separated from Contact Details)</div>
                <p style="margin-top:4px;">${escapeHtml(patient.clinicalNotes)}</p>
              </div>`
            : ''
        }
        <div class="vp-overview-teaser">
          <div>
            <div class="detail-kv-label">Dental Treatment Plan</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-primary); margin-top:2px;">
              <span class="mono">${dentalPlanModel.existingList.length}</span> Existing · <span class="mono" style="color:var(--primary);">${dentalPlanModel.proposedList.length}</span> Proposed
              <span style="font-weight:500; color:var(--text-muted);">(${escapeHtml(formatCurrency(dentalPlanModel.proposedValue))} est.)</span>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="drwOpenArchChartBtn">
            ${iconSvg('treatments', 14)}<span>View Arch Chart</span>
          </button>
        </div>
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">Follow-up Tasks (${followups.length})</h3>
        ${
          followups.length
            ? `<div class="list-stack">
                ${followups
                  .map(
                    (f) => `
                  <div class="list-row">
                    <div>
                      <div class="list-row-title">${escapeHtml(f.reason)}</div>
                      <div class="list-row-sub mono">${escapeHtml(formatDate(f.dueDate))} · ${escapeHtml(f.priority)} · ${escapeHtml(f.status)}</div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No follow-up tasks linked to this patient.</p>`
        }
      </div>

      <div class="drawer-section">
        <h3 class="drawer-section-title">Patient QR Check-in Pass</h3>
        <div class="qr-drawer-card">
          <div class="qr-drawer-canvas-wrap">
            <canvas id="drwPatientQrCanvas" width="136" height="136" aria-label="Patient QR code for ${escapeHtml(patient.fullName)}"></canvas>
          </div>
          <div class="qr-drawer-meta">
            <div style="font-weight:600; font-size:13px; color:var(--text-primary);">${escapeHtml(patient.fullName)}</div>
            <div class="mono" style="font-size:11px; color:var(--text-muted); word-break:break-all;">${escapeHtml(buildPatientQrPayload(patient))}</div>
            <p style="font-size:12px; color:var(--text-secondary); margin:4px 0 8px;">Scan at front desk to open this record instantly.</p>
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              <button type="button" class="btn btn-sm btn-secondary" id="drwDownloadQrBtn">${iconSvg('download', 14)}<span>Download PNG</span></button>
              <button type="button" class="btn btn-sm btn-primary" id="drwPrintQrBtn">${iconSvg('printer', 14)}<span>Print Pass</span></button>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (activeDrawerTab === 'recall') {
    tabBody = `
      <div class="drawer-section" style="border-top:none; padding-top:0;">
        <h3 class="drawer-section-title">Add Recall / Contact Note</h3>
        <form id="drwAddNoteForm" style="display:flex; gap:8px;">
          <input type="text" name="note" class="input" style="flex:1;" placeholder="Log call outcome or patient request..." required />
          <button type="submit" class="btn btn-secondary">Save</button>
        </form>
      </div>
      <div class="drawer-section">
        <h3 class="drawer-section-title">Recall Outreach & Completion Log (${history.length})</h3>
        ${
          history.length
            ? `<div class="list-stack">
                ${history
                  .map(
                    (h) => `
                  <div class="list-row">
                    <div>
                      <div class="list-row-title">${escapeHtml(h.action)} · <span class="mono" style="font-weight:500; font-size:12px;">${escapeHtml(formatDate(h.date))}</span></div>
                      <div class="list-row-sub">${escapeHtml(h.channel)}${h.outcome ? ` · ${escapeHtml(h.outcome)}` : ''} · ${escapeHtml(h.note)}</div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No recall outreach or completion logged yet.</p>`
        }
      </div>
    `;
  } else if (activeDrawerTab === 'appointments') {
    tabBody = `
      <div class="drawer-section" style="border-top:none; padding-top:0;">
        <h3 class="drawer-section-title">Appointments (${appointments.length})</h3>
        ${
          appointments.length
            ? `<div class="list-stack">
                ${appointments
                  .map(
                    (a) => `
                  <div class="list-row">
                    <div>
                      <div class="list-row-title">${escapeHtml(formatDate(a.date))} · <span class="mono">${escapeHtml(formatTime12h(a.time))}</span></div>
                      <div class="list-row-sub">${escapeHtml(a.treatmentType)} · ${escapeHtml(a.dentistName)} · <strong>${escapeHtml(a.status)}</strong></div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No confirmed or past clinic appointments recorded yet.</p>`
        }
      </div>
    `;
  } else if (activeDrawerTab === 'treatments') {
    tabBody = `
      <div class="drawer-section" style="border-top:none; padding-top:0;">
        ${renderVisualTreatmentPlanHtml(dentalPlanModel, {
          selectedTooth: activeArchState.tooth,
          filterMode: activeArchState.filter
        })}
      </div>
      ${
        rxRecords.length
          ? `<div class="drawer-section">
              <h4 class="drawer-section-title">Clinical Records & Prescriptions (${rxRecords.length})</h4>
              <div class="list-stack">
                ${rxRecords
                  .map(
                    (r) => `
                  <div class="list-row">
                    <div>
                      <div class="list-row-title">${escapeHtml(r.diagnosis)}</div>
                      <div class="list-row-sub">${escapeHtml(formatDate(r.visitDate))} · ${escapeHtml(r.dentistName)} · ${r.finalized ? 'Finalized' : 'Draft'}</div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
    `;
  } else {
    const totalPaid = invoices.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
    const totalBal = invoices.reduce((s, i) => s + (Number(i.balance) || 0), 0);
    tabBody = `
      <div class="drawer-section" style="border-top:none; padding-top:0;">
        <div class="detail-kv-grid" style="margin-bottom:14px;">
          <div>
            <div class="detail-kv-label">Total Paid</div>
            <div class="detail-kv-value mono" style="color:var(--success-text);">${escapeHtml(formatCurrency(totalPaid))}</div>
          </div>
          <div>
            <div class="detail-kv-label">Outstanding Balance</div>
            <div class="detail-kv-value mono" style="color:${totalBal > 0 ? 'var(--danger)' : 'var(--text-primary)'};">${escapeHtml(formatCurrency(totalBal))}</div>
          </div>
        </div>
        <h3 class="drawer-section-title">Invoices (${invoices.length})</h3>
        ${
          invoices.length
            ? `<div class="list-stack">
                ${invoices
                  .map(
                    (inv) => `
                  <div class="list-row">
                    <div>
                      <div class="list-row-title mono">${escapeHtml(inv.invoiceNumber)} · ${escapeHtml(formatCurrency(inv.total))}</div>
                      <div class="list-row-sub">${escapeHtml(formatDate(inv.date))} · ${escapeHtml(inv.paymentStatus)} (Bal: <span class="mono">${escapeHtml(formatCurrency(inv.balance))}</span>)</div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No invoices generated for this patient yet.</p>`
        }
      </div>
    `;
  }

  openDrawer({
    title: patient.fullName,
    subtitle: `${patient.id} · ${patient.treatmentType} · ${patient.patientStatus}`,
    bodyHtml: `
      <div class="drawer-section" style="padding-top:0; border-top:none;">
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:14px;">
          ${renderRecallStatusLabel(evalRes.status)}
          <span class="meta-inline">
            <span class="mono">${escapeHtml(formatDate(patient.nextRecallDate))}</span>
            <span class="meta-sep">·</span>
            <span>${escapeHtml(evalRes.relativeLabel)}</span>
          </span>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-sm btn-primary" id="drwWaBtn">${iconSvg('message', 14)}<span>WhatsApp</span></button>
          <a href="tel:${escapeHtml(telHref)}" class="btn btn-sm btn-secondary">${iconSvg('phone', 14)}<span>Call</span></a>
          <button type="button" class="btn btn-sm btn-accent" id="drwCompleteBtn">${iconSvg('checkCircle', 14)}<span>Mark Completed</span></button>
          <button type="button" class="btn btn-sm btn-secondary" id="drwFollowupBtn">${iconSvg('followups', 14)}<span>Follow-up</span></button>
          <button type="button" class="btn btn-sm btn-secondary" id="drwReschedBtn">${iconSvg('calendar', 14)}<span>Reschedule</span></button>
          <button type="button" class="btn btn-sm btn-secondary" id="drwEditBtn">${iconSvg('edit', 14)}<span>Edit</span></button>
        </div>
      </div>

      <div class="drawer-tabs" role="tablist" aria-label="Patient history sections">
        <button type="button" class="drawer-tab-btn ${activeDrawerTab === 'overview' ? 'active' : ''}" data-drw-tab="overview">Overview</button>
        <button type="button" class="drawer-tab-btn ${activeDrawerTab === 'recall' ? 'active' : ''}" data-drw-tab="recall">Recall (${history.length})</button>
        <button type="button" class="drawer-tab-btn ${activeDrawerTab === 'appointments' ? 'active' : ''}" data-drw-tab="appointments">Visits (${appointments.length})</button>
        <button type="button" class="drawer-tab-btn ${activeDrawerTab === 'treatments' ? 'active' : ''}" data-drw-tab="treatments">Treatment Plan (${treatments.length})</button>
        <button type="button" class="drawer-tab-btn ${activeDrawerTab === 'payments' ? 'active' : ''}" data-drw-tab="payments">Billing (${invoices.length})</button>
      </div>

      ${tabBody}
    `,
    onMount: (bodyEl) => {
      const rerender = () => {
        openPatientProfileDrawer(patient.id, onRefresh);
        if (typeof onRefresh === 'function') onRefresh();
      };

      bodyEl.querySelectorAll('[data-drw-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeDrawerTab = btn.dataset.drwTab;
          openPatientProfileDrawer(patient.id, onRefresh);
        });
      });

      bodyEl.querySelector('#drwWaBtn')?.addEventListener('click', () => openWhatsAppModalForPatient(patient.id, rerender));
      bodyEl.querySelector('#drwCompleteBtn')?.addEventListener('click', () => openCompleteRecallModal(patient.id, rerender));
      bodyEl.querySelector('#drwFollowupBtn')?.addEventListener('click', () => openQuickFollowupForPatient(patient.id, rerender));
      bodyEl.querySelector('#drwReschedBtn')?.addEventListener('click', () => openRescheduleRecallModal(patient.id, rerender));
      bodyEl.querySelector('#drwEditBtn')?.addEventListener('click', () => {
        closeDrawer();
        openPatientFormModal(patient.id, onRefresh);
      });

      bodyEl.querySelector('#drwAddNoteForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = e.target.querySelector('input[name="note"]');
        if (input && input.value.trim()) {
          addPatientRecallNote(patient.id, input.value.trim());
          showToast('Recall note saved.', 'success');
          rerender();
        }
      });

      const qrCanvas = /** @type {HTMLCanvasElement | null} */ (bodyEl.querySelector('#drwPatientQrCanvas'));
      if (qrCanvas) {
        renderPatientQrToCanvas(qrCanvas, patient, { width: 136 }).catch(() => {});
      }
      bodyEl.querySelector('#drwDownloadQrBtn')?.addEventListener('click', () => downloadPatientQrPng(patient));
      bodyEl.querySelector('#drwPrintQrBtn')?.addEventListener('click', () => openPatientQrPassModal(patient));
      bodyEl.querySelector('#drwOpenArchChartBtn')?.addEventListener('click', () => {
        activeDrawerTab = 'treatments';
        openPatientProfileDrawer(patient.id, onRefresh);
      });

      if (activeDrawerTab === 'treatments') {
        mountVisualTreatmentPlan(bodyEl, {
          model: dentalPlanModel,
          initialTooth: activeArchState.tooth,
          initialFilter: activeArchState.filter,
          onStateChange: (next) => {
            activeArchState.tooth = next.selectedTooth;
            activeArchState.filter = next.filterMode;
          },
          onAddTreatment: ({ toothNumber = '', status = 'Planned' }) => {
            if (toothNumber) activeArchState.tooth = toothNumber;
            openPatientTreatmentModal(
              { prefillPatientId: patient.id, prefillTooth: toothNumber, prefillStatus: status },
              rerender
            );
          },
          onEditTreatment: (treatmentId) => {
            openPatientTreatmentModal({ editingId: treatmentId }, rerender);
          },
          onMarkCompleted: (treatmentId) => {
            const targetTrt = treatments.find((t) => t.id === treatmentId);
            if (!targetTrt) return;
            const res = savePatientTreatment({ ...targetTrt, status: 'Completed' }, targetTrt.id);
            if (res.ok) {
              showToast(`Marked ${targetTrt.treatmentName} as completed.`, 'success');
              rerender();
            }
          }
        });
      }
    }
  });
}

export function exportPatientsCSV() {
  const patients = getPatients();
  const rows = patients.map((p) => {
    const evalRes = evaluatePatientRecall(p);
    return {
      id: p.id,
      fullName: p.fullName,
      mobile: p.mobile,
      email: p.email,
      dob: p.dob,
      gender: p.gender,
      address: p.address || '',
      allergies: p.allergies || '',
      medicalAlerts: p.medicalAlerts || '',
      treatmentType: p.treatmentType,
      lastVisitDate: p.lastVisitDate,
      nextRecallDate: p.nextRecallDate,
      recallStatus: evalRes.status,
      dentistName: p.dentistName,
      preferredContactMethod: p.preferredContactMethod,
      recallInterval: formatIntervalLabel(p.recallInterval, p.customIntervalDays),
      patientStatus: p.patientStatus,
      clinicalNotes: p.clinicalNotes
    };
  });

  downloadCSV(
    `dentaldesk-patients-${todayISO()}.csv`,
    [
      { key: 'id', label: 'Patient ID' },
      { key: 'fullName', label: 'Full Name' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'email', label: 'Email' },
      { key: 'dob', label: 'DOB' },
      { key: 'gender', label: 'Gender' },
      { key: 'address', label: 'Address' },
      { key: 'allergies', label: 'Allergies' },
      { key: 'medicalAlerts', label: 'Medical Alerts' },
      { key: 'treatmentType', label: 'Treatment Type' },
      { key: 'lastVisitDate', label: 'Last Visit Date' },
      { key: 'nextRecallDate', label: 'Next Recall Date' },
      { key: 'recallStatus', label: 'Recall Status' },
      { key: 'dentistName', label: 'Dentist' },
      { key: 'preferredContactMethod', label: 'Preferred Contact' },
      { key: 'recallInterval', label: 'Recall Interval' },
      { key: 'patientStatus', label: 'Patient Status' },
      { key: 'clinicalNotes', label: 'Clinical Notes' }
    ],
    rows
  );
  showToast(`Exported ${rows.length} patients to CSV.`, 'success');
}

const CSV_IMPORT_FIELDS = [
  { key: 'fullName', label: 'Full Name *', aliases: ['full name', 'fullname', 'patient name', 'name'] },
  { key: 'mobile', label: 'Mobile *', aliases: ['mobile', 'phone', 'phone number', 'mobile number', 'contact', 'whatsapp'] },
  { key: 'id', label: 'Patient ID (Optional)', aliases: ['patient id', 'patientid', 'id', 'uhid', 'mrn'] },
  { key: 'email', label: 'Email', aliases: ['email', 'email address', 'e-mail'] },
  { key: 'dob', label: 'DOB', aliases: ['dob', 'date of birth', 'birth date', 'birthdate'] },
  { key: 'gender', label: 'Gender', aliases: ['gender', 'sex'] },
  { key: 'address', label: 'Address / Locality', aliases: ['address', 'locality', 'city', 'location'] },
  { key: 'treatmentType', label: 'Treatment Type', aliases: ['treatment type', 'treatment', 'procedure', 'service'] },
  { key: 'lastVisitDate', label: 'Last Visit Date', aliases: ['last visit date', 'last visit', 'visit date'] },
  { key: 'nextRecallDate', label: 'Next Recall Date', aliases: ['next recall date', 'recall date', 'next recall', 'due date'] },
  { key: 'recallInterval', label: 'Recall Interval', aliases: ['recall interval', 'interval', 'frequency'] },
  { key: 'dentistName', label: 'Dentist', aliases: ['dentist', 'dentist name', 'doctor', 'clinician'] },
  { key: 'preferredContactMethod', label: 'Preferred Contact', aliases: ['preferred contact', 'contact method', 'channel'] },
  { key: 'patientStatus', label: 'Patient Status', aliases: ['patient status', 'status', 'tier'] },
  { key: 'allergies', label: 'Allergies', aliases: ['allergies', 'allergy'] },
  { key: 'medicalAlerts', label: 'Medical Alerts', aliases: ['medical alerts', 'medical alert', 'alerts', 'conditions'] },
  { key: 'clinicalNotes', label: 'Clinical Notes', aliases: ['clinical notes', 'notes', 'remarks'] }
];

function autoDetectCsvMapping(headers) {
  const mapping = {};
  const normalizedHeaders = headers.map((h) => h.trim().toLowerCase().replace(/[_-]+/g, ' '));
  const usedCols = new Set();

  for (const field of CSV_IMPORT_FIELDS) {
    let matchedIdx = -1;
    for (const alias of field.aliases) {
      const idx = normalizedHeaders.findIndex((nh, i) => !usedCols.has(i) && nh === alias);
      if (idx >= 0) {
        matchedIdx = idx;
        break;
      }
    }
    if (matchedIdx < 0) {
      for (const alias of field.aliases) {
        const idx = normalizedHeaders.findIndex((nh, i) => !usedCols.has(i) && nh.includes(alias));
        if (idx >= 0) {
          matchedIdx = idx;
          break;
        }
      }
    }
    mapping[field.key] = matchedIdx;
    if (matchedIdx >= 0) usedCols.add(matchedIdx);
  }
  return mapping;
}

function downloadSamplePatientsCSV() {
  const today = todayISO();
  downloadCSV(
    'dentaldesk-patients-import-template.csv',
    [
      { key: 'id', label: 'Patient ID' },
      { key: 'fullName', label: 'Full Name' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'email', label: 'Email' },
      { key: 'dob', label: 'DOB' },
      { key: 'gender', label: 'Gender' },
      { key: 'address', label: 'Address' },
      { key: 'allergies', label: 'Allergies' },
      { key: 'medicalAlerts', label: 'Medical Alerts' },
      { key: 'treatmentType', label: 'Treatment Type' },
      { key: 'lastVisitDate', label: 'Last Visit Date' },
      { key: 'nextRecallDate', label: 'Next Recall Date' },
      { key: 'dentistName', label: 'Dentist' },
      { key: 'preferredContactMethod', label: 'Preferred Contact' },
      { key: 'recallInterval', label: 'Recall Interval' },
      { key: 'patientStatus', label: 'Patient Status' },
      { key: 'clinicalNotes', label: 'Clinical Notes' }
    ],
    [
      {
        id: '',
        fullName: 'Aarav Deshpande',
        mobile: '+91 98200 12345',
        email: 'aarav.d@example.com',
        dob: '1988-05-14',
        gender: 'Male',
        address: 'Kothrud, Pune 411038',
        allergies: 'None reported',
        medicalAlerts: '',
        treatmentType: 'Dental cleaning',
        lastVisitDate: today,
        nextRecallDate: addDays(today, 180),
        dentistName: 'Dr. Shrikant Deshmukh',
        preferredContactMethod: 'WhatsApp',
        recallInterval: '6m',
        patientStatus: 'Active',
        clinicalNotes: 'Routine hygiene recall.'
      },
      {
        id: '',
        fullName: 'Meera Joshi',
        mobile: '+91 98200 67890',
        email: 'meera.j@example.com',
        dob: '1993-11-02',
        gender: 'Female',
        address: 'Baner, Pune 411045',
        allergies: 'Penicillin',
        medicalAlerts: 'Mild dental anxiety',
        treatmentType: 'Root canal',
        lastVisitDate: today,
        nextRecallDate: '',
        dentistName: 'Dr. Ananya Kulkarni',
        preferredContactMethod: 'Phone Call',
        recallInterval: '3m',
        patientStatus: 'Needs Special Care',
        clinicalNotes: 'Crown follow-up in 3 months.'
      }
    ]
  );
  showToast('Sample CSV template downloaded.', 'info');
}

export function openImportPatientsModal(onImported = null) {
  const MAX_CSV_BYTES = 5 * 1024 * 1024;
  const MAX_CSV_ROWS = 5000;

  let parsedHeaders = [];
  let parsedRows = [];
  let mapping = {};
  let validationSummary = null;
  let loadedFileName = '';

  const buildMappedObjects = () =>
    parsedRows.map((row) => {
      const obj = {};
      for (const field of CSV_IMPORT_FIELDS) {
        const colIdx = mapping[field.key];
        obj[field.key] = colIdx >= 0 && colIdx < row.length ? row[colIdx] : '';
      }
      return obj;
    });

  openModal({
    title: 'Import Patients from CSV',
    wide: true,
    bodyHtml: `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="alert-banner alert-banner-info" style="margin-bottom:0;" role="note">
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; width:100%; font-size:13px;">
            <span>Upload a CSV spreadsheet (up to 5 MB / 5,000 rows). Blank Patient IDs are auto-assigned; explicit IDs are checked to prevent duplicates.</span>
            <button type="button" class="btn btn-sm btn-secondary" id="csvSampleTemplateBtn">${iconSvg('download', 14)}<span>Sample CSV</span></button>
          </div>
        </div>

        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:12px;">
          <label class="btn btn-secondary" style="cursor:pointer;">
            ${iconSvg('upload', 15)}<span>Choose CSV File</span>
            <input type="file" id="csvImportFileInput" accept=".csv,text/csv" hidden />
          </label>
          <span id="csvFileStatus" style="font-size:13px; color:var(--text-secondary);">No file selected yet.</span>
        </div>

        <div id="csvMappingWrap" hidden>
          <div style="font-size:13px; font-weight:700; color:var(--text-primary); margin-bottom:8px;">Column Mapping</div>
          <div id="csvMappingGrid" class="form-grid" style="grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap:10px;"></div>
        </div>

        <div id="csvPreviewWrap" hidden>
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:8px;">
            <div style="font-size:13px; font-weight:700; color:var(--text-primary);">Validation Preview</div>
            <div id="csvValidationSummary" class="meta-inline"></div>
          </div>
          <div class="table-container" style="max-height:260px; overflow:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>ID</th>
                  <th>Full Name</th>
                  <th>Mobile</th>
                  <th>Next Recall</th>
                  <th>Validation</th>
                </tr>
              </thead>
              <tbody id="csvPreviewBody"></tbody>
            </table>
          </div>
          <div id="csvPreviewTruncateNote" class="form-hint" style="margin-top:6px;" hidden></div>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="csvImportCancelBtn">Cancel</button>
      <button type="button" class="btn btn-primary" id="csvImportCommitBtn" disabled>Import Valid Patients</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const fileInput = bodyEl.querySelector('#csvImportFileInput');
      const fileStatusEl = bodyEl.querySelector('#csvFileStatus');
      const mappingWrap = bodyEl.querySelector('#csvMappingWrap');
      const mappingGrid = bodyEl.querySelector('#csvMappingGrid');
      const previewWrap = bodyEl.querySelector('#csvPreviewWrap');
      const summaryEl = bodyEl.querySelector('#csvValidationSummary');
      const previewBody = bodyEl.querySelector('#csvPreviewBody');
      const truncateNote = bodyEl.querySelector('#csvPreviewTruncateNote');
      const commitBtn = footerEl.querySelector('#csvImportCommitBtn');

      footerEl.querySelector('#csvImportCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#csvSampleTemplateBtn')?.addEventListener('click', downloadSamplePatientsCSV);

      const refreshPreview = () => {
        validationSummary = validateAndNormalizeCsvPatientRows(buildMappedObjects());
        previewWrap.hidden = false;

        summaryEl.innerHTML = `
          <span class="mono" style="font-weight:700; color:var(--success-text);">${validationSummary.validCount} ready</span>
          <span class="meta-sep">·</span>
          <span class="mono" style="font-weight:700; color:${validationSummary.invalidCount > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${validationSummary.invalidCount} invalid / duplicate</span>
        `;

        const previewSlice = validationSummary.results.slice(0, 50);
        previewBody.innerHTML = previewSlice
          .map(
            (r) => `
          <tr>
            <td class="mono">${r.rowNumber}</td>
            <td class="mono">${escapeHtml(r.data.id || 'Auto')}</td>
            <td>${escapeHtml(r.data.fullName || '—')}</td>
            <td class="mono">${escapeHtml(r.data.mobile || '—')}</td>
            <td class="mono">${escapeHtml(r.data.nextRecallDate || '—')}</td>
            <td>
              ${
                r.ok
                  ? `<span class="status-label status-completed">${iconSvg('check', 12)}<span>Ready</span></span>`
                  : `<span style="color:var(--danger); font-size:12px; font-weight:600;">${escapeHtml(r.errors.join('; '))}</span>`
              }
            </td>
          </tr>
        `
          )
          .join('');

        if (validationSummary.results.length > 50) {
          truncateNote.hidden = false;
          truncateNote.textContent = `Showing first 50 of ${validationSummary.results.length} rows.`;
        } else {
          truncateNote.hidden = true;
        }

        commitBtn.disabled = validationSummary.validCount === 0;
        commitBtn.textContent =
          validationSummary.validCount > 0
            ? `Import ${validationSummary.validCount} Valid Patient${validationSummary.validCount === 1 ? '' : 's'}`
            : 'Import Valid Patients';
      };

      const renderMappingUI = () => {
        mappingWrap.hidden = false;
        mappingGrid.innerHTML = CSV_IMPORT_FIELDS.map(
          (field) => `
          <div class="form-field">
            <label class="form-label" for="csvMap_${escapeHtml(field.key)}">${escapeHtml(field.label)}</label>
            <select id="csvMap_${escapeHtml(field.key)}" class="select" style="height:34px; font-size:13px;" data-csv-map="${escapeHtml(field.key)}">
              <option value="-1" ${mapping[field.key] < 0 ? 'selected' : ''}>-- Ignore / Default --</option>
              ${parsedHeaders
                .map(
                  (h, idx) =>
                    `<option value="${idx}" ${mapping[field.key] === idx ? 'selected' : ''}>${escapeHtml(h)}</option>`
                )
                .join('')}
            </select>
          </div>
        `
        ).join('');

        mappingGrid.querySelectorAll('[data-csv-map]').forEach((sel) => {
          sel.addEventListener('change', () => {
            mapping[sel.dataset.csvMap] = Number(sel.value);
            refreshPreview();
          });
        });
      };

      fileInput?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > MAX_CSV_BYTES) {
          showToast('CSV file exceeds the 5 MB limit.', 'error');
          e.target.value = '';
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          const text = String(reader.result || '');
          const parsed = parseCSV(text);
          if (!parsed.headers.length || !parsed.rows.length) {
            showToast('CSV must contain a header row and at least one patient row.', 'error');
            e.target.value = '';
            return;
          }
          if (parsed.rows.length > MAX_CSV_ROWS) {
            showToast(`CSV has ${parsed.rows.length} rows; max ${MAX_CSV_ROWS} rows per import.`, 'error');
            e.target.value = '';
            return;
          }

          loadedFileName = file.name;
          parsedHeaders = parsed.headers;
          parsedRows = parsed.rows;
          mapping = autoDetectCsvMapping(parsedHeaders);
          fileStatusEl.innerHTML = `<strong>${escapeHtml(loadedFileName)}</strong> · <span class="mono">${parsedRows.length}</span> rows detected`;

          renderMappingUI();
          refreshPreview();
        };
        reader.readAsText(file);
      });

      commitBtn?.addEventListener('click', () => {
        if (!validationSummary || validationSummary.validCount === 0) return;
        const validPayload = validationSummary.results.filter((r) => r.ok).map((r) => r.data);
        const res = importPatientsBulk(validPayload);
        if (!res.ok) {
          showToast(res.error || 'No records imported.', 'error');
          return;
        }
        const skippedTotal = validationSummary.invalidCount + (res.skippedDuplicates || 0);
        closeModal();
        showToast(
          skippedTotal > 0
            ? `Imported ${res.importedCount} patients (${skippedTotal} invalid/duplicate skipped).`
            : `Imported ${res.importedCount} patients from CSV.`,
          'success'
        );
        if (typeof onImported === 'function') onImported();
      });
    }
  });
}

/**
 * Renders the Patients Management module.
 * @param {HTMLElement} container
 */
export function renderPatientsView(container) {
  const allPatients = getPatients();
  const q = viewState.search.trim().toLowerCase();

  const enriched = allPatients.map((p) => ({
    ...p,
    eval: evaluatePatientRecall(p)
  }));

  const filtered = enriched.filter((p) => {
    if (q) {
      const hay = `${p.id} ${p.fullName} ${p.mobile} ${p.email} ${p.dentistName} ${p.treatmentType} ${p.address || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (viewState.treatment !== 'All' && p.treatmentType !== viewState.treatment) return false;
    if (viewState.recallStatus !== 'All' && p.eval.status !== viewState.recallStatus) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (viewState.sortBy === 'nameAsc') return a.fullName.localeCompare(b.fullName);
    if (viewState.sortBy === 'nameDesc') return b.fullName.localeCompare(a.fullName);
    if (viewState.sortBy === 'recallDesc') return b.nextRecallDate.localeCompare(a.nextRecallDate);
    return a.nextRecallDate.localeCompare(b.nextRecallDate);
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / viewState.pageSize));
  if (viewState.page > totalPages) viewState.page = totalPages;
  const startIdx = (viewState.page - 1) * viewState.pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + viewState.pageSize);

  const statusFilterOptions = [
    'All',
    RECALL_STATUS.OVERDUE,
    RECALL_STATUS.DUE_TODAY,
    RECALL_STATUS.DUE_SOON,
    RECALL_STATUS.CONTACTED,
    RECALL_STATUS.UPCOMING,
    RECALL_STATUS.COMPLETED
  ];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Patients Directory</h2>
        <p class="page-subheading">${totalItems} matching records · ${allPatients.length} total registered</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="patScanQrBtn">
          ${iconSvg('qrCode', 16)}<span>Scan QR</span>
        </button>
        <button type="button" class="btn btn-secondary" id="patImportCsvBtn">
          ${iconSvg('upload', 16)}<span>Import CSV</span>
        </button>
        <button type="button" class="btn btn-secondary" id="patExportCsvBtn">
          ${iconSvg('download', 16)}<span>Export CSV</span>
        </button>
        <button type="button" class="btn btn-primary" id="patAddNewBtn">
          ${iconSvg('plus', 16)}<span>Add Patient</span>
        </button>
      </div>
    </div>

    <div class="toolbar">
      <div class="toolbar-group" style="flex:1; min-width:220px;">
        <input
          type="search"
          id="patSearchInput"
          class="input"
          style="min-width:220px; flex:1; max-width:320px;"
          placeholder="Search name, ID, phone, dentist, locality..."
          value="${escapeHtml(viewState.search)}"
          aria-label="Search patients"
        />
        <select id="patTreatmentFilter" class="select" aria-label="Filter by treatment">
          <option value="All" ${viewState.treatment === 'All' ? 'selected' : ''}>All Treatments</option>
          ${TREATMENT_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${viewState.treatment === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
        </select>
        <select id="patStatusFilter" class="select" aria-label="Filter by recall status">
          ${statusFilterOptions.map((s) => `<option value="${escapeHtml(s)}" ${viewState.recallStatus === s ? 'selected' : ''}>${s === 'All' ? 'All Recall Statuses' : escapeHtml(s)}</option>`).join('')}
        </select>
      </div>
      <div class="toolbar-group">
        <select id="patSortSelect" class="select" aria-label="Sort patients">
          <option value="recallAsc" ${viewState.sortBy === 'recallAsc' ? 'selected' : ''}>Recall Date: Earliest</option>
          <option value="recallDesc" ${viewState.sortBy === 'recallDesc' ? 'selected' : ''}>Recall Date: Latest</option>
          <option value="nameAsc" ${viewState.sortBy === 'nameAsc' ? 'selected' : ''}>Name: A to Z</option>
          <option value="nameDesc" ${viewState.sortBy === 'nameDesc' ? 'selected' : ''}>Name: Z to A</option>
        </select>
        ${
          viewState.search || viewState.treatment !== 'All' || viewState.recallStatus !== 'All'
            ? `<button type="button" class="btn btn-ghost" id="patResetFiltersBtn">Reset</button>`
            : ''
        }
      </div>
    </div>

    <div class="table-container">
      ${
        pageItems.length
          ? `<div class="table-scroll">
              <table class="data-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Contact</th>
                    <th>Treatment & Dentist</th>
                    <th>Next Recall</th>
                    <th>Recall Status</th>
                    <th class="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${pageItems
                    .map((p) => {
                      const hasAlert = Boolean(p.medicalAlerts || (p.allergies && p.allergies !== 'None reported'));
                      return `
                    <tr>
                      <td data-label="Patient">
                        <button type="button" class="btn-ghost" data-view-patient="${escapeHtml(p.id)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                          ${escapeHtml(p.fullName)}
                        </button>
                        <div class="meta-inline">
                          <span class="mono">${escapeHtml(p.id)}</span>
                          <span class="meta-sep">·</span>
                          <span>${escapeHtml(p.patientStatus)}</span>
                          ${hasAlert ? `<span class="meta-sep">·</span><span style="color:var(--danger); font-weight:600;">Alert</span>` : ''}
                        </div>
                      </td>
                      <td data-label="Contact">
                        <div class="mono" style="font-size:13px;">${escapeHtml(p.mobile)}</div>
                        <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.preferredContactMethod)}${p.address ? ` · ${escapeHtml(p.address)}` : ''}</div>
                      </td>
                      <td data-label="Treatment">
                        <div style="font-weight:500;">${escapeHtml(p.treatmentType)}</div>
                        <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.dentistName || '—')}</div>
                      </td>
                      <td data-label="Next Recall">
                        <div class="mono" style="font-size:13px; font-weight:600;">${escapeHtml(formatDate(p.nextRecallDate))}</div>
                        <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.eval.relativeLabel)} · ${escapeHtml(formatIntervalLabel(p.recallInterval, p.customIntervalDays))}</div>
                      </td>
                      <td data-label="Status">
                        ${renderRecallStatusLabel(p.eval.status)}
                      </td>
                      <td class="num" data-label="Actions">
                        <div class="table-row-actions">
                          <button type="button" class="icon-btn" title="View profile" aria-label="View profile of ${escapeHtml(p.fullName)}" data-view-patient="${escapeHtml(p.id)}">${iconSvg('eye', 16)}</button>
                          <button type="button" class="icon-btn" title="WhatsApp recall" aria-label="WhatsApp ${escapeHtml(p.fullName)}" data-wa-patient="${escapeHtml(p.id)}">${iconSvg('message', 16)}</button>
                          <button type="button" class="icon-btn" title="Edit patient" aria-label="Edit ${escapeHtml(p.fullName)}" data-edit-patient="${escapeHtml(p.id)}">${iconSvg('edit', 16)}</button>
                          <button type="button" class="icon-btn" title="Delete patient" aria-label="Delete ${escapeHtml(p.fullName)}" data-del-patient="${escapeHtml(p.id)}" style="color:var(--danger);">${iconSvg('trash', 16)}</button>
                        </div>
                      </td>
                    </tr>
                  `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="pagination-bar">
              <div>
                Showing <span class="mono">${startIdx + 1}–${Math.min(startIdx + viewState.pageSize, totalItems)}</span> of <span class="mono">${totalItems}</span>
              </div>
              <div class="pagination-controls">
                <select id="patPageSizeSelect" class="select" style="height:34px; font-size:13px;" aria-label="Rows per page">
                  ${[10, 25, 50].map((sz) => `<option value="${sz}" ${viewState.pageSize === sz ? 'selected' : ''}>${sz} / page</option>`).join('')}
                </select>
                <button type="button" class="btn btn-sm btn-secondary" id="patPrevPageBtn" ${viewState.page <= 1 ? 'disabled' : ''}>${iconSvg('chevronLeft', 15)}</button>
                <span class="mono" style="padding:0 6px;">${viewState.page} / ${totalPages}</span>
                <button type="button" class="btn btn-sm btn-secondary" id="patNextPageBtn" ${viewState.page >= totalPages ? 'disabled' : ''}>${iconSvg('chevronRight', 15)}</button>
              </div>
            </div>`
          : `<div class="empty-state">
              <div class="empty-state-icon">${iconSvg('patients', 22)}</div>
              <div class="empty-state-title">No matching patients found</div>
              <p class="empty-state-desc">Adjust your search or status filter, or register a new patient to start tracking recalls.</p>
              <button type="button" class="btn btn-primary" id="patEmptyAddBtn">${iconSvg('plus', 16)}<span>Add Patient</span></button>
            </div>`
      }
    </div>
  `;

  const rerender = () => renderPatientsView(container);

  container.querySelector('#patAddNewBtn')?.addEventListener('click', () => openPatientFormModal(null, rerender));
  container.querySelector('#patEmptyAddBtn')?.addEventListener('click', () => openPatientFormModal(null, rerender));
  container.querySelector('#patScanQrBtn')?.addEventListener('click', () =>
    openPatientQrScannerModal({
      onPatientFound: (foundPatient) => {
        activeDrawerTab = 'overview';
        openPatientProfileDrawer(foundPatient.id, rerender);
      }
    })
  );
  container.querySelector('#patImportCsvBtn')?.addEventListener('click', () => openImportPatientsModal(rerender));
  container.querySelector('#patExportCsvBtn')?.addEventListener('click', exportPatientsCSV);

  const searchInput = container.querySelector('#patSearchInput');
  searchInput?.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    rerender();
    const nextInput = container.querySelector('#patSearchInput');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  container.querySelector('#patTreatmentFilter')?.addEventListener('change', (e) => {
    viewState.treatment = e.target.value;
    viewState.page = 1;
    rerender();
  });

  container.querySelector('#patStatusFilter')?.addEventListener('change', (e) => {
    viewState.recallStatus = e.target.value;
    viewState.page = 1;
    rerender();
  });

  container.querySelector('#patSortSelect')?.addEventListener('change', (e) => {
    viewState.sortBy = e.target.value;
    rerender();
  });

  container.querySelector('#patResetFiltersBtn')?.addEventListener('click', () => {
    viewState.search = '';
    viewState.treatment = 'All';
    viewState.recallStatus = 'All';
    viewState.page = 1;
    rerender();
  });

  container.querySelector('#patPageSizeSelect')?.addEventListener('change', (e) => {
    viewState.pageSize = Number(e.target.value) || 10;
    viewState.page = 1;
    rerender();
  });

  container.querySelector('#patPrevPageBtn')?.addEventListener('click', () => {
    if (viewState.page > 1) {
      viewState.page--;
      rerender();
    }
  });

  container.querySelector('#patNextPageBtn')?.addEventListener('click', () => {
    if (viewState.page < totalPages) {
      viewState.page++;
      rerender();
    }
  });

  container.querySelectorAll('[data-view-patient]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeDrawerTab = 'overview';
      openPatientProfileDrawer(btn.dataset.viewPatient, rerender);
    });
  });

  container.querySelectorAll('[data-wa-patient]').forEach((btn) => {
    btn.addEventListener('click', () => openWhatsAppModalForPatient(btn.dataset.waPatient, rerender));
  });

  container.querySelectorAll('[data-edit-patient]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientFormModal(btn.dataset.editPatient, rerender));
  });

  if (document.body.dataset.role !== 'dentist') container.querySelectorAll('[data-del-patient]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = getPatientById(btn.dataset.delPatient);
      if (!p) return;
      openConfirmDialog({
        title: 'Delete Patient Record',
        message: `Are you sure you want to delete ${p.fullName} (${p.id})? Linked appointments, treatments, clinical records, invoices, follow-up tasks, and reminders for this patient will also be removed.`,
        confirmLabel: 'Delete Patient',
        danger: true,
        onConfirm: () => {
          deletePatient(p.id);
          showToast(`Deleted patient ${p.fullName}.`, 'info');
          rerender();
        }
      });
    });
  });
}
