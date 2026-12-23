import { iconSvg } from './icons.js';
import { RECALL_INTERVAL_OPTIONS } from './recall-engine.js';
import {
  clearAllData,
  getSettings,
  resetDemoData,
  restoreFromBackup,
  saveTemplate,
  updateSettings
} from './storage.js';
import {
  closeModal,
  escapeHtml,
  generateUID,
  isSafeRasterDataUrl,
  openConfirmDialog,
  openModal,
  setFormattingPreferences,
  showToast,
} from './utils.js';
import { exportPatientsCSV } from './patients.js';
import { exportAppointmentsCSV } from './appointments.js';
import { exportBillingCSV } from './billing.js';
import { exportFollowupsCSV } from './followups.js';

function openDentistModal(editingId = null, onDone = null) {
  const settings = getSettings();
  const existing = editingId ? (settings.dentists || []).find((d) => d.id === editingId) : null;

  openModal({
    title: existing ? 'Edit Dentist' : 'Add Dentist',
    bodyHtml: `
      <form id="dentistForm" class="form-grid" novalidate>
        <div class="form-field form-field-full">
          <label class="form-label" for="docNameInput">Dentist Name *</label>
          <input id="docNameInput" name="name" type="text" class="input" required placeholder="e.g., Dr. Kavita Rao" value="${escapeHtml(existing?.name || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="docSpecInput">Specialty</label>
          <input id="docSpecInput" name="specialty" type="text" class="input" placeholder="e.g., Periodontics" value="${escapeHtml(existing?.specialty || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="docPhoneInput">Direct Phone</label>
          <input id="docPhoneInput" name="phone" type="tel" class="input" placeholder="+91 ..." value="${escapeHtml(existing?.phone || '')}" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="docCancelBtn">Cancel</button>
      <button type="submit" form="dentistForm" class="btn btn-primary">${existing ? 'Save Dentist' : 'Add Dentist'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#docCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#dentistForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) {
          showToast('Dentist name is required.', 'error');
          return;
        }
        const list = [...(getSettings().dentists || [])];
        if (existing) {
          const idx = list.findIndex((d) => d.id === existing.id);
          if (idx >= 0) {
            list[idx] = {
              ...list[idx],
              name,
              specialty: String(fd.get('specialty') || '').trim(),
              phone: String(fd.get('phone') || '').trim()
            };
          }
        } else {
          list.push({
            id: generateUID('DOC'),
            name,
            specialty: String(fd.get('specialty') || '').trim(),
            phone: String(fd.get('phone') || '').trim()
          });
        }
        updateSettings({ dentists: list });
        closeModal();
        showToast(existing ? 'Dentist updated.' : 'Dentist added.', 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

function openTemplateModal(editingId = null, onDone = null) {
  const settings = getSettings();
  const existing = editingId ? (settings.templates || []).find((t) => t.id === editingId) : null;

  openModal({
    title: existing ? 'Edit Message Template' : 'New Message Template',
    bodyHtml: `
      <form id="tplForm" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="tplNameInput">Template Name *</label>
          <input id="tplNameInput" name="name" type="text" class="input" required placeholder="e.g., Hygiene 6-Month Checkup" value="${escapeHtml(existing?.name || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="tplLangSelect">Language</label>
          <select id="tplLangSelect" name="language" class="select">
            <option value="en" ${(existing?.language || 'en') === 'en' ? 'selected' : ''}>English</option>
            <option value="hi" ${existing?.language === 'hi' ? 'selected' : ''}>Hindi (हिन्दी)</option>
            <option value="mr" ${existing?.language === 'mr' ? 'selected' : ''}>Marathi (मराठी)</option>
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="tplBodyInput">Message Body *</label>
          <textarea id="tplBodyInput" name="body" class="textarea" style="min-height:170px;" required>${escapeHtml(existing?.body || '')}</textarea>
          <span class="form-hint">Available placeholders: {patient_name}, {clinic_name}, {clinic_phone}, {treatment_type}, {recall_date}, {dentist_name}</span>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="tplCancelBtn">Cancel</button>
      <button type="submit" form="tplForm" class="btn btn-primary">Save Template</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#tplCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#tplForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        const body = String(fd.get('body') || '').trim();
        const language = String(fd.get('language') || 'en');
        if (!name || !body) {
          showToast('Template name and body are required.', 'error');
          return;
        }
        saveTemplate({ id: existing?.id, name, language, body });
        closeModal();
        showToast('Message template saved.', 'success');
        if (typeof onDone === 'function') onDone();
      });
    }
  });
}

/**
 * Renders the Settings & Data Management module.
 * @param {HTMLElement} container
 * @param {{ applyTheme: (theme: string) => void, refreshShell: () => void }} appHooks
 */
export function renderSettingsView(container, appHooks) {
  const settings = getSettings();
  const dentists = settings.dentists || [];
  const templates = settings.templates || [];
  const hasLogo = isSafeRasterDataUrl(settings.clinicLogoDataUrl);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Clinic Settings & Data Management</h2>
        <p class="page-subheading">Configure clinic branding, localization, dentists, recall defaults, message templates, and browser backups</p>
      </div>
    </div>

    <div class="local-notice-card" role="note">
      <div style="color:var(--warning); flex-shrink:0; margin-top:2px;">${iconSvg('lock', 20)}</div>
      <div>
        <div style="font-weight:700; font-size:14px; color:var(--text-primary);">Local Browser Storage & Privacy Notice</div>
        <p style="font-size:13px; color:var(--text-secondary); margin-top:3px;">
          ${document.body.dataset.role === 'demo' ? 'Sample workspace. Changes disappear when you leave. Use fictional records only.' : 'Records are encrypted in this browser profile. Save a vault backup before clearing site data. CSV files, printouts and messages leave the vault without its protection.'}
        </p>
      </div>
    </div>

    <div class="settings-grid">
      <!-- Clinic Profile & Recall Defaults -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Clinic Profile & Localization</h3>
            <p class="card-subtitle">Used across invoices, prescriptions, WhatsApp templates, and exports</p>
          </div>
        </div>
        <form id="clinicSettingsForm" class="form-grid" novalidate>
          <div class="form-field form-field-full">
            <label class="form-label">Clinic Logo (PNG, JPEG, or WebP · Max 512 KB)</label>
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              ${
                hasLogo
                  ? `<img src="${escapeHtml(settings.clinicLogoDataUrl)}" alt="Clinic Logo Preview" style="width:48px; height:48px; object-fit:cover; border-radius:10px; border:1px solid var(--border-hairline);" />`
                  : `<div style="width:48px; height:48px; border-radius:10px; border:1px dashed var(--border-strong); display:flex; align-items:center; justify-content:center; color:var(--text-muted);">${iconSvg('radar', 20)}</div>`
              }
              <label class="btn btn-sm btn-secondary" style="cursor:pointer;">
                ${iconSvg('upload', 14)}<span>${hasLogo ? 'Replace Logo' : 'Upload Logo'}</span>
                <input type="file" id="setClinicLogoInput" accept="image/png,image/jpeg,image/webp" hidden />
              </label>
              ${
                hasLogo
                  ? `<button type="button" class="btn btn-sm btn-ghost" id="setRemoveLogoBtn" style="color:var(--danger);">Remove Logo</button>`
                  : ''
              }
            </div>
          </div>

          <div class="form-field form-field-full">
            <label class="form-label" for="setClinicName">Clinic Name *</label>
            <input id="setClinicName" name="clinicName" type="text" class="input" required value="${escapeHtml(settings.clinicName)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="setClinicPhone">Clinic Phone</label>
            <input id="setClinicPhone" name="clinicPhone" type="tel" class="input" value="${escapeHtml(settings.clinicPhone)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="setClinicEmail">Clinic Email</label>
            <input id="setClinicEmail" name="clinicEmail" type="email" class="input" value="${escapeHtml(settings.clinicEmail)}" />
          </div>
          <div class="form-field form-field-full">
            <label class="form-label" for="setClinicAddress">Clinic Address</label>
            <input id="setClinicAddress" name="clinicAddress" type="text" class="input" value="${escapeHtml(settings.clinicAddress)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="setCurrencySelect">Default Currency</label>
            <select id="setCurrencySelect" name="defaultCurrency" class="select">
              <option value="INR" ${(settings.defaultCurrency || 'INR') === 'INR' ? 'selected' : ''}>INR (₹ Indian Rupee)</option>
              <option value="USD" ${settings.defaultCurrency === 'USD' ? 'selected' : ''}>USD ($ US Dollar)</option>
              <option value="EUR" ${settings.defaultCurrency === 'EUR' ? 'selected' : ''}>EUR (€ Euro)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="setDateFormatSelect">Date Format</label>
            <select id="setDateFormatSelect" name="dateFormat" class="select">
              <option value="MMM D, YYYY" ${(settings.dateFormat || 'MMM D, YYYY') === 'MMM D, YYYY' ? 'selected' : ''}>MMM D, YYYY (Nov 29, 2026)</option>
              <option value="DD/MM/YYYY" ${settings.dateFormat === 'DD/MM/YYYY' ? 'selected' : ''}>DD/MM/YYYY (29/11/2026)</option>
              <option value="MM/DD/YYYY" ${settings.dateFormat === 'MM/DD/YYYY' ? 'selected' : ''}>MM/DD/YYYY (11/29/2026)</option>
              <option value="YYYY-MM-DD" ${settings.dateFormat === 'YYYY-MM-DD' ? 'selected' : ''}>YYYY-MM-DD (2026-11-29)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="setLangSelect">Preferred Outreach Language</label>
            <select id="setLangSelect" name="language" class="select">
              <option value="en" ${(settings.language || 'en') === 'en' ? 'selected' : ''}>English</option>
              <option value="hi" ${settings.language === 'hi' ? 'selected' : ''}>Hindi (हिन्दी)</option>
              <option value="mr" ${settings.language === 'mr' ? 'selected' : ''}>Marathi (मराठी)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="setDefaultInterval">Default Recall Interval</label>
            <select id="setDefaultInterval" name="defaultRecallInterval" class="select">
              ${RECALL_INTERVAL_OPTIONS.filter((o) => o.value !== 'custom')
                .map((o) => `<option value="${o.value}" ${settings.defaultRecallInterval === o.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="setThemeSelect">Appearance Theme</label>
            <select id="setThemeSelect" name="theme" class="select">
              <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Light Theme</option>
              <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Dark Theme</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="setAvgRecallVal">Illustrative Avg Recall Value</label>
            <input id="setAvgRecallVal" name="avgRecallTreatmentValue" type="number" min="0" step="100" class="input mono" value="${Number(settings.avgRecallTreatmentValue) || 1500}" />
          </div>
          <div class="form-field form-field-full" style="align-items:flex-start;">
            <button type="submit" class="btn btn-primary">Save Clinic Settings</button>
          </div>
        </form>
      </div>

      <!-- Dentist Information -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Dentist Roster</h3>
            <p class="card-subtitle">${dentists.length} clinicians configured</p>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="addDentistBtn">${iconSvg('plus', 14)}<span>Add Dentist</span></button>
        </div>
        ${
          dentists.length
            ? `<div class="list-stack">
                ${dentists
                  .map(
                    (d) => `
                  <div class="list-row">
                    <div>
                      <div class="list-row-title">${escapeHtml(d.name)}</div>
                      <div class="list-row-sub">${escapeHtml(d.specialty || 'General Dentistry')}${d.phone ? ` · <span class="mono">${escapeHtml(d.phone)}</span>` : ''}</div>
                    </div>
                    <div style="display:flex; gap:4px;">
                      <button type="button" class="icon-btn" title="Edit dentist" data-edit-doc="${escapeHtml(d.id)}">${iconSvg('edit', 15)}</button>
                      <button type="button" class="icon-btn" title="Remove dentist" data-del-doc="${escapeHtml(d.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<p style="font-size:13px; color:var(--text-muted);">No dentists added yet.</p>`
        }
      </div>

      <!-- Message Templates -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">WhatsApp & Recall Templates</h3>
            <p class="card-subtitle">English, Hindi, and Marathi outreach templates for manual sending</p>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="addTemplateBtn">${iconSvg('plus', 14)}<span>New Template</span></button>
        </div>
        <div class="list-stack">
          ${templates
            .map(
              (t) => `
            <div class="list-row">
              <div style="min-width:0;">
                <div class="list-row-title">${escapeHtml(t.name)}</div>
                <div class="list-row-sub truncate" style="max-width:340px;">${escapeHtml(t.body.replace(/\n+/g, ' '))}</div>
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0;">
                <button type="button" class="btn btn-sm btn-secondary" data-edit-tpl="${escapeHtml(t.id)}">Edit</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <!-- Data Export, Backup & Demo Controls -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Data Backup, Export & Reset</h3>
            <p class="card-subtitle">CSV exports are readable by anyone who has the file.</p>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:14px;">
          <div style="display:flex; flex-wrap:wrap; gap:10px;">
            <button type="button" class="btn btn-secondary" id="setExportPatientsCsv">${iconSvg('download', 15)}<span>Patients CSV</span></button>
            <button type="button" class="btn btn-secondary" id="setExportApptsCsv">${iconSvg('download', 15)}<span>Appointments CSV</span></button>
            <button type="button" class="btn btn-secondary" id="setExportInvoicesCsv">${iconSvg('download', 15)}<span>Invoices CSV</span></button>
            <button type="button" class="btn btn-secondary" id="setExportFollowupsCsv">${iconSvg('download', 15)}<span>Follow-ups CSV</span></button>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:10px; padding-top:12px; border-top:1px solid var(--border-hairline);">
            <button type="button" class="btn btn-primary" id="setBackupJsonBtn" ${document.body.dataset.role === 'demo' ? 'hidden' : ''}>${iconSvg('download', 15)}<span>Access &amp; encrypted backup</span></button>
            <label class="btn btn-secondary" style="cursor:pointer;">
              ${iconSvg('upload', 15)}<span>Import older plain JSON</span>
              <input type="file" id="setRestoreJsonInput" accept="application/json,.json" hidden />
            </label>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:10px; padding-top:12px; border-top:1px solid var(--border-hairline);">
            <button type="button" class="btn btn-secondary" id="setResetDemoBtn" ${document.body.dataset.role !== 'demo' ? 'hidden' : ''}>${iconSvg('refresh', 15)}<span>Reset Demo Data (34 Patients)</span></button>
            <button type="button" class="btn btn-danger" id="setClearAllBtn">${iconSvg('trash', 15)}<span>Clear clinic records</span></button>
          </div>
        </div>
      </div>
    </div>
  `;

  const rerender = () => {
    renderSettingsView(container, appHooks);
    appHooks.refreshShell();
  };

  container.querySelector('#setClinicLogoInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      showToast('Clinic logo must be 512 KB or smaller.', 'error');
      e.target.value = '';
      return;
    }
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      showToast('Please select a PNG, JPEG, or WebP image.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!isSafeRasterDataUrl(dataUrl)) {
        showToast('Unsupported image file.', 'error');
        return;
      }
      updateSettings({ clinicLogoDataUrl: dataUrl });
      showToast('Clinic logo updated.', 'success');
      rerender();
    };
    reader.readAsDataURL(file);
  });

  container.querySelector('#setRemoveLogoBtn')?.addEventListener('click', () => {
    updateSettings({ clinicLogoDataUrl: '' });
    showToast('Clinic logo removed.', 'info');
    rerender();
  });

  container.querySelector('#clinicSettingsForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const clinicName = String(fd.get('clinicName') || '').trim();
    if (!clinicName) {
      showToast('Clinic name cannot be empty.', 'error');
      return;
    }
    const theme = String(fd.get('theme') || 'light');
    const defaultCurrency = String(fd.get('defaultCurrency') || 'INR');
    const dateFormat = String(fd.get('dateFormat') || 'MMM D, YYYY');
    const language = String(fd.get('language') || 'en');
    const avgRecallTreatmentValue = Math.max(0, Number(fd.get('avgRecallTreatmentValue')) || 1500);

    updateSettings({
      clinicName,
      clinicPhone: String(fd.get('clinicPhone') || '').trim(),
      clinicEmail: String(fd.get('clinicEmail') || '').trim(),
      clinicAddress: String(fd.get('clinicAddress') || '').trim(),
      defaultRecallInterval: String(fd.get('defaultRecallInterval') || '6m'),
      defaultCurrency,
      dateFormat,
      language,
      avgRecallTreatmentValue,
      theme
    });
    setFormattingPreferences({ dateFormat, currency: defaultCurrency });
    appHooks.applyTheme(theme);
    appHooks.refreshShell();
    showToast('Clinic settings saved.', 'success');
  });

  container.querySelector('#setThemeSelect')?.addEventListener('change', (e) => {
    const theme = e.target.value;
    updateSettings({ theme });
    appHooks.applyTheme(theme);
  });

  container.querySelector('#addDentistBtn')?.addEventListener('click', () => openDentistModal(null, rerender));
  container.querySelectorAll('[data-edit-doc]').forEach((btn) => {
    btn.addEventListener('click', () => openDentistModal(btn.dataset.editDoc, rerender));
  });
  container.querySelectorAll('[data-del-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Remove Dentist',
        message: 'Remove this dentist from the clinic roster?',
        confirmLabel: 'Remove',
        danger: true,
        onConfirm: () => {
          const updated = (getSettings().dentists || []).filter((d) => d.id !== btn.dataset.delDoc);
          updateSettings({ dentists: updated });
          showToast('Dentist removed.', 'info');
          rerender();
        }
      });
    });
  });

  container.querySelector('#addTemplateBtn')?.addEventListener('click', () => openTemplateModal(null, rerender));
  container.querySelectorAll('[data-edit-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => openTemplateModal(btn.dataset.editTpl, rerender));
  });

  container.querySelector('#setExportPatientsCsv')?.addEventListener('click', exportPatientsCSV);
  container.querySelector('#setExportApptsCsv')?.addEventListener('click', exportAppointmentsCSV);
  container.querySelector('#setExportInvoicesCsv')?.addEventListener('click', exportBillingCSV);
  container.querySelector('#setExportFollowupsCsv')?.addEventListener('click', exportFollowupsCSV);

  container.querySelector('#setBackupJsonBtn')?.addEventListener('click', () => {
    document.querySelector('#accountButton').click();
  });
  if (document.body.dataset.role === 'demo') container.querySelector('#setRestoreJsonInput').closest('label').hidden = true;

  container.querySelector('#setRestoreJsonInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Backup file exceeds the 5 MB safety limit.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const previewCount = parsed?.data?.patients?.length ?? parsed?.patients?.length ?? 0;
        openConfirmDialog({
          title: 'Import older plain JSON Backup',
          message: `This will replace your current browser data with ${previewCount} patient records from "${file.name}". Continue?`,
          confirmLabel: 'Restore Backup',
          onConfirm: () => {
            const res = restoreFromBackup(parsed);
            if (!res.ok) {
              showToast(res.error, 'error');
              return;
            }
            appHooks.applyTheme(getSettings().theme || 'light');
            showToast(`Restored ${res.count} patients from backup.`, 'success');
            rerender();
          }
        });
      } catch {
        showToast('Could not parse JSON backup file.', 'error');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  });

  container.querySelector('#setResetDemoBtn')?.addEventListener('click', () => {
    openConfirmDialog({
      title: 'Reset Demo Dataset',
      message: 'Replace current records with the 34-patient sample dental clinic dataset?',
      confirmLabel: 'Reset Demo Data',
      onConfirm: () => {
        resetDemoData();
        showToast('Demo dataset restored (34 patients).', 'success');
        rerender();
      }
    });
  });

  container.querySelector('#setClearAllBtn')?.addEventListener('click', () => {
    openModal({
      title: 'Clear clinic records',
      bodyHtml: `
        <p style="font-size:14px; color:var(--text-secondary); margin-bottom:12px;">
          This permanently removes all patients, appointments, treatments, clinical records, invoices, follow-ups, campaigns and the original import archive from this workspace. Clinic settings, accounts, exports and backups remain.
        </p>
        <div class="form-field">
          <label class="form-label" for="clearConfirmInput">Type <strong>CLEAR</strong> to confirm</label>
          <input id="clearConfirmInput" type="text" class="input" placeholder="CLEAR" autocomplete="off" />
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" id="clrCancelBtn">Cancel</button>
        <button type="button" class="btn btn-danger" id="clrConfirmBtn" disabled>Clear clinic records</button>
      `,
      onMount: (bodyEl, footerEl) => {
        const input = bodyEl.querySelector('#clearConfirmInput');
        const confirmBtn = footerEl.querySelector('#clrConfirmBtn');
        footerEl.querySelector('#clrCancelBtn')?.addEventListener('click', closeModal);
        input.addEventListener('input', () => {
          confirmBtn.disabled = input.value.trim().toUpperCase() !== 'CLEAR';
        });
        confirmBtn.addEventListener('click', () => {
          clearAllData();
          closeModal();
          showToast('All local clinic data cleared.', 'info');
          rerender();
        });
      }
    });
  });
}
