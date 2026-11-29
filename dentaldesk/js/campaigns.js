import { iconSvg } from './icons.js';
import {
  deleteCampaign,
  getCampaigns,
  getPatientById,
  getPatients,
  getSettings,
  saveCampaign,
  setCampaignPatientStatus,
  TREATMENT_TYPES
} from './storage.js';
import { evaluatePatientRecall, RECALL_STATUS, renderRecallStatusLabel, renderRecallTemplate } from './recall-engine.js';
import {
  addDays,
  buildWhatsAppUrl,
  closeModal,
  copyToClipboard,
  diffDays,
  escapeHtml,
  formatDate,
  openConfirmDialog,
  openModal,
  sanitizePhoneForTel,
  showToast,
  todayISO
} from './utils.js';

const cmpState = {
  selectedCampaignId: null,
  selectedPatientId: null
};

const SEGMENTS = [
  'All patients',
  'Overdue patients',
  'Due this week',
  'Due this month',
  'Specific treatment type'
];

export function filterPatientsForSegment(segment, treatmentFilter = '') {
  const patients = getPatients();
  const today = todayISO();

  return patients.filter((p) => {
    const evalRes = evaluatePatientRecall(p, today);
    if (segment === 'All patients') return true;
    if (segment === 'Overdue patients') return evalRes.status === RECALL_STATUS.OVERDUE;
    if (segment === 'Due this week') {
      return (
        evalRes.status === RECALL_STATUS.DUE_TODAY ||
        evalRes.status === RECALL_STATUS.DUE_SOON ||
        (evalRes.daysRemaining >= 0 && evalRes.daysRemaining <= 7)
      );
    }
    if (segment === 'Due this month') {
      const d = diffDays(p.nextRecallDate, today);
      return d >= 0 && d <= 30 && evalRes.status !== RECALL_STATUS.COMPLETED;
    }
    if (segment === 'Specific treatment type') {
      return !treatmentFilter || p.treatmentType === treatmentFilter;
    }
    return true;
  });
}

function openCampaignFormModal(editingId = null, onSaved = null) {
  const existing = editingId ? getCampaigns().find((c) => c.id === editingId) : null;
  const settings = getSettings();
  const templates = settings.templates || [];
  const today = todayISO();

  const initialSegment = existing?.segment || 'Overdue patients';
  const initialTreatment = existing?.treatmentFilter || TREATMENT_TYPES[0];
  const initialSelectedSet = new Set(
    existing ? existing.patientIds || [] : filterPatientsForSegment(initialSegment, initialTreatment).map((p) => p.id)
  );

  openModal({
    title: existing ? `Edit Campaign · ${existing.name}` : 'Create Recall Campaign',
    bodyHtml: `
      <form id="campaignForm" class="form-grid" novalidate>
        <div class="form-field form-field-full">
          <label class="form-label" for="cmpNameInput">Campaign Name *</label>
          <input id="cmpNameInput" name="name" type="text" class="input" required placeholder="e.g., December Overdue Recall Outreach" value="${escapeHtml(existing?.name || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="cmpTypeSelect">Campaign Type</label>
          <select id="cmpTypeSelect" name="type" class="select">
            ${['WhatsApp Outreach', 'Phone Recall Drive', 'WhatsApp & Call Mix'].map((t) => `<option value="${t}" ${existing?.type === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="cmpStatusSelect">Campaign Status</label>
          <select id="cmpStatusSelect" name="status" class="select">
            ${['Draft', 'Active', 'Paused', 'Completed'].map((s) => `<option value="${s}" ${(existing?.status || 'Active') === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="cmpStartInput">Start Date *</label>
          <input id="cmpStartInput" name="startDate" type="date" class="input" required value="${escapeHtml(existing?.startDate || today)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="cmpEndInput">End Date *</label>
          <input id="cmpEndInput" name="endDate" type="date" class="input" required value="${escapeHtml(existing?.endDate || addDays(today, 14))}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="cmpSegmentSelect">Target Patient Segment</label>
          <select id="cmpSegmentSelect" name="segment" class="select">
            ${SEGMENTS.map((seg) => `<option value="${escapeHtml(seg)}" ${initialSegment === seg ? 'selected' : ''}>${escapeHtml(seg)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field" id="cmpTreatmentWrap" style="${initialSegment === 'Specific treatment type' ? '' : 'display:none;'}">
          <label class="form-label" for="cmpTreatmentSelect">Treatment Type</label>
          <select id="cmpTreatmentSelect" name="treatmentFilter" class="select">
            ${TREATMENT_TYPES.map((tr) => `<option value="${escapeHtml(tr)}" ${initialTreatment === tr ? 'selected' : ''}>${escapeHtml(tr)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field form-field-full">
          <label class="form-label" for="cmpTemplateSelect">Default WhatsApp Message Template</label>
          <select id="cmpTemplateSelect" name="templateId" class="select">
            ${templates.map((t) => `<option value="${escapeHtml(t.id)}" ${existing?.templateId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field form-field-full">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <label class="form-label">Selected Patients (<span id="cmpSelCount" class="mono">0</span>)</label>
            <button type="button" class="btn btn-sm btn-ghost" id="cmpSelectMatchingBtn">Match Segment Automatically</button>
          </div>
          <div id="cmpPatientChecklist" style="max-height:190px; overflow-y:auto; border:1px solid var(--border-hairline); border-radius:var(--radius-md); padding:8px 10px; background:var(--bg-canvas); display:flex; flex-direction:column; gap:6px;"></div>
        </div>

        <div id="cmpFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="cmpCancelBtn">Cancel</button>
      <button type="submit" form="campaignForm" class="btn btn-primary">${existing ? 'Save Campaign' : 'Create Campaign'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#campaignForm');
      const segEl = bodyEl.querySelector('#cmpSegmentSelect');
      const trWrap = bodyEl.querySelector('#cmpTreatmentWrap');
      const trEl = bodyEl.querySelector('#cmpTreatmentSelect');
      const listEl = bodyEl.querySelector('#cmpPatientChecklist');
      const countEl = bodyEl.querySelector('#cmpSelCount');
      const errEl = bodyEl.querySelector('#cmpFormError');
      const allPatients = getPatients();

      const renderChecklist = () => {
        listEl.innerHTML = allPatients.length
          ? allPatients
              .map((p) => {
                const evalRes = evaluatePatientRecall(p);
                const checked = initialSelectedSet.has(p.id) ? 'checked' : '';
                return `
                  <label style="display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:13px; cursor:pointer; padding:3px 2px;">
                    <span style="display:flex; align-items:center; gap:8px;">
                      <input type="checkbox" value="${escapeHtml(p.id)}" ${checked} />
                      <strong>${escapeHtml(p.fullName)}</strong>
                      <span style="color:var(--text-muted);">${escapeHtml(p.treatmentType)}</span>
                    </span>
                    <span class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(evalRes.status)}</span>
                  </label>
                `;
              })
              .join('')
          : `<span style="font-size:13px; color:var(--text-muted);">No patients registered yet.</span>`;

        const updateCount = () => {
          countEl.textContent = String(listEl.querySelectorAll('input[type="checkbox"]:checked').length);
        };
        listEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
          cb.addEventListener('change', () => {
            if (cb.checked) initialSelectedSet.add(cb.value);
            else initialSelectedSet.delete(cb.value);
            updateCount();
          });
        });
        updateCount();
      };

      const applySegment = () => {
        const isTreatment = segEl.value === 'Specific treatment type';
        trWrap.style.display = isTreatment ? '' : 'none';
        const matched = filterPatientsForSegment(segEl.value, trEl.value);
        initialSelectedSet.clear();
        matched.forEach((p) => initialSelectedSet.add(p.id));
        renderChecklist();
      };

      segEl.addEventListener('change', applySegment);
      trEl.addEventListener('change', applySegment);
      bodyEl.querySelector('#cmpSelectMatchingBtn')?.addEventListener('click', applySegment);
      renderChecklist();

      footerEl.querySelector('#cmpCancelBtn')?.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const payload = Object.fromEntries(fd.entries());
        payload.patientIds = Array.from(initialSelectedSet);
        const res = saveCampaign(payload, editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        cmpState.selectedCampaignId = res.campaign.id;
        closeModal();
        showToast(existing ? 'Campaign updated.' : 'Campaign created.', 'success');
        if (typeof onSaved === 'function') onSaved();
      });
    }
  });
}

function getCampaignStats(camp) {
  const ids = camp.patientIds || [];
  const statuses = camp.patientStatuses || {};
  let contacted = 0;
  let completed = 0;
  for (const id of ids) {
    if (statuses[id] === 'Contacted') contacted++;
    if (statuses[id] === 'Completed') {
      contacted++;
      completed++;
    }
  }
  return { total: ids.length, contacted, completed };
}

/**
 * Renders the Recall Campaigns & WhatsApp Message Generator module.
 * @param {HTMLElement} container
 */
export function renderCampaignsView(container) {
  const embedded = container?.id === 'radarCampaignsHost';
  const campaigns = getCampaigns();
  const settings = getSettings();
  const templates = settings.templates || [];

  if (!cmpState.selectedCampaignId || !campaigns.some((c) => c.id === cmpState.selectedCampaignId)) {
    cmpState.selectedCampaignId = campaigns[0]?.id || null;
  }

  const activeCampaign = campaigns.find((c) => c.id === cmpState.selectedCampaignId) || null;
  const campaignPatients = (activeCampaign?.patientIds || [])
    .map((id) => getPatientById(id))
    .filter(Boolean);

  if (!cmpState.selectedPatientId || !campaignPatients.some((p) => p.id === cmpState.selectedPatientId)) {
    cmpState.selectedPatientId = campaignPatients[0]?.id || null;
  }

  const selectedPatient = campaignPatients.find((p) => p.id === cmpState.selectedPatientId) || null;
  const activeTemplate =
    templates.find((t) => t.id === activeCampaign?.templateId) ||
    templates.find((t) => t.id === settings.activeTemplateId) ||
    templates[0];

  const previewText = selectedPatient
    ? renderRecallTemplate(activeTemplate?.body || '', selectedPatient, settings)
    : 'Select a patient from a campaign to generate a personalized recall message.';

  container.innerHTML = `
    ${
      embedded
        ? `<div class="toolbar">
            <div>
              <h3 class="card-title">Recall Campaigns & WhatsApp Message Generator</h3>
              <p class="card-subtitle">Select a segment and prepare personalized messages in English, Hindi, or Marathi for manual WhatsApp outreach</p>
            </div>
            <div class="toolbar-group">
              <button type="button" class="btn btn-primary" id="cmpNewBtn">${iconSvg('plus', 16)}<span>New Campaign</span></button>
            </div>
          </div>`
        : `<div class="page-header">
            <div>
              <h2 class="page-heading">Recall Campaigns & WhatsApp Outreach</h2>
              <p class="page-subheading">Organize targeted recall drives and manually reach out via WhatsApp or phone — messages are never sent automatically</p>
            </div>
            <div class="page-actions">
              <button type="button" class="btn btn-primary" id="cmpNewBtn">${iconSvg('plus', 16)}<span>New Campaign</span></button>
            </div>
          </div>

          <div class="alert-banner alert-banner-info">
            <div style="display:flex; align-items:center; gap:10px; font-size:13px;">
              ${iconSvg('info', 17)}
              <span><strong>Manual Outreach Workflow:</strong> Click <em>Open WhatsApp</em> to prefill a personalized message in WhatsApp, then record whether the patient was contacted or completed their visit.</span>
            </div>
          </div>`
    }

    ${
      campaigns.length
        ? `<div class="campaigns-layout">
            <div style="display:flex; flex-direction:column; gap:18px;">
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Active & Saved Campaigns</h3>
                    <p class="card-subtitle">${campaigns.length} recall campaigns</p>
                  </div>
                </div>
                <div class="list-stack">
                  ${campaigns
                    .map((c) => {
                      const st = getCampaignStats(c);
                      const isSel = c.id === activeCampaign?.id;
                      return `
                        <div class="list-row" style="${isSel ? 'background:var(--primary-soft); margin:0 -12px; padding:12px; border-radius:var(--radius-md);' : ''}">
                          <div style="min-width:0; flex:1;">
                            <button type="button" class="btn-ghost" data-select-camp="${escapeHtml(c.id)}" style="border:none; padding:0; text-align:left; font-weight:700; font-size:15px; background:transparent; color:var(--text-primary);">
                              ${escapeHtml(c.name)}
                            </button>
                            <div class="meta-inline" style="margin-top:3px;">
                              <span>${escapeHtml(c.segment)}</span>
                              <span class="meta-sep">·</span>
                              <span>${escapeHtml(c.status)}</span>
                              <span class="meta-sep">·</span>
                              <span class="mono">${escapeHtml(formatDate(c.startDate))} – ${escapeHtml(formatDate(c.endDate))}</span>
                            </div>
                            <div class="meta-inline" style="margin-top:4px; color:var(--text-secondary);">
                              <span class="mono">${st.total}</span><span>selected</span>
                              <span class="meta-sep">·</span>
                              <span class="mono">${st.contacted}</span><span>contacted</span>
                              <span class="meta-sep">·</span>
                              <span class="mono">${st.completed}</span><span>completed</span>
                            </div>
                          </div>
                          <div style="display:flex; gap:4px; flex-shrink:0;">
                            <button type="button" class="icon-btn" title="Edit campaign" data-edit-camp="${escapeHtml(c.id)}">${iconSvg('edit', 15)}</button>
                            <button type="button" class="icon-btn" title="Delete campaign" data-del-camp="${escapeHtml(c.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>

              ${
                activeCampaign
                  ? `<div class="card" style="padding:0; overflow:hidden;">
                      <div style="padding:16px 20px; border-bottom:1px solid var(--border-hairline); display:flex; align-items:center; justify-content:space-between; gap:10px;">
                        <div>
                          <h3 class="card-title">${escapeHtml(activeCampaign.name)} · Patient Roster</h3>
                          <p class="card-subtitle">${campaignPatients.length} patients in segment</p>
                        </div>
                      </div>
                      ${
                        campaignPatients.length
                          ? `<div class="table-scroll">
                              <table class="data-table mobile-card-table">
                                <thead>
                                  <tr>
                                    <th>Patient</th>
                                    <th>Recall Status</th>
                                    <th>Campaign Tracking</th>
                                    <th class="num">Outreach</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  ${campaignPatients
                                    .map((p) => {
                                      const evalRes = evaluatePatientRecall(p);
                                      const track = activeCampaign.patientStatuses?.[p.id] || 'Pending';
                                      const isCurr = p.id === selectedPatient?.id;
                                      const telHref = sanitizePhoneForTel(p.mobile);
                                      return `
                                        <tr style="${isCurr ? 'background:var(--primary-soft);' : ''}">
                                          <td data-label="Patient">
                                            <button type="button" class="btn-ghost" data-pick-pat="${escapeHtml(p.id)}" style="border:none; padding:0; text-align:left; font-weight:700; background:transparent; color:var(--text-primary);">
                                              ${escapeHtml(p.fullName)}
                                            </button>
                                            <div class="meta-inline">
                                              <span class="mono">${escapeHtml(p.mobile)}</span>
                                              <span class="meta-sep">·</span>
                                              <span>${escapeHtml(p.treatmentType)}</span>
                                            </div>
                                          </td>
                                          <td data-label="Recall Status">${renderRecallStatusLabel(evalRes.status)}</td>
                                          <td data-label="Campaign Status">
                                            <select class="select" style="height:34px; font-size:13px;" data-camp-pat-status="${escapeHtml(p.id)}" aria-label="Outreach status for ${escapeHtml(p.fullName)}">
                                              <option value="Pending" ${track === 'Pending' ? 'selected' : ''}>Pending</option>
                                              <option value="Contacted" ${track === 'Contacted' ? 'selected' : ''}>Contacted</option>
                                              <option value="Completed" ${track === 'Completed' ? 'selected' : ''}>Completed</option>
                                            </select>
                                          </td>
                                          <td class="num" data-label="Outreach">
                                            <div class="table-row-actions">
                                              <button type="button" class="btn btn-sm btn-secondary" data-pick-pat="${escapeHtml(p.id)}">Message</button>
                                              <a href="tel:${escapeHtml(telHref)}" class="icon-btn" title="Call ${escapeHtml(p.fullName)}" aria-label="Call ${escapeHtml(p.fullName)}">${iconSvg('phone', 15)}</a>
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
                              <div class="empty-state-title">No patients selected in this campaign</div>
                              <button type="button" class="btn btn-secondary" data-edit-camp="${escapeHtml(activeCampaign.id)}">Edit Campaign Patients</button>
                            </div>`
                      }
                    </div>`
                  : ''
              }
            </div>

            <!-- WhatsApp Message Generator Panel -->
            <div class="card" style="position:sticky; top:84px;">
              <div class="card-header">
                <div>
                  <h3 class="card-title">WhatsApp Message Generator</h3>
                  <p class="card-subtitle">${selectedPatient ? `Personalized for ${escapeHtml(selectedPatient.fullName)}` : 'Select a patient from the roster'}</p>
                </div>
              </div>

              <div class="form-grid">
                <div class="form-field form-field-full">
                  <label class="form-label" for="genTemplateSelect">Template</label>
                  <select id="genTemplateSelect" class="select">
                    ${templates.map((t) => `<option value="${escapeHtml(t.id)}" ${t.id === activeTemplate?.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
                  </select>
                </div>

                <div class="form-field form-field-full">
                  <label class="form-label" for="genMessageEditor">Message Preview & Custom Edit</label>
                  <textarea id="genMessageEditor" class="textarea" style="min-height:190px;">${escapeHtml(previewText)}</textarea>
                  <div class="template-tokens">
                    <span class="form-hint" style="width:100%;">Variables supported: {patient_name}, {clinic_name}, {treatment_type}, {recall_date}, {dentist_name}, {clinic_phone}</span>
                  </div>
                </div>
              </div>

              ${
                selectedPatient
                  ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:16px;">
                      <button type="button" class="btn btn-secondary" id="genCopyBtn">${iconSvg('copy', 15)}<span>Copy Message</span></button>
                      <a id="genWaOpenLink" href="${escapeHtml(buildWhatsAppUrl(selectedPatient.mobile, previewText))}" target="_blank" rel="noopener noreferrer" class="btn btn-accent">
                        ${iconSvg('external', 15)}<span>Open WhatsApp</span>
                      </a>
                      <a href="tel:${escapeHtml(sanitizePhoneForTel(selectedPatient.mobile))}" class="btn btn-secondary">${iconSvg('phone', 15)}<span>Call</span></a>
                      <button type="button" class="btn btn-primary" id="genMarkContactedBtn">${iconSvg('check', 15)}<span>Mark Contacted</span></button>
                    </div>`
                  : ''
              }
            </div>
          </div>`
        : `<div class="card">
            <div class="empty-state">
              <div class="empty-state-icon">${iconSvg('campaigns', 22)}</div>
              <div class="empty-state-title">No recall campaigns yet</div>
              <p class="empty-state-desc">Create a campaign targeting overdue recalls, weekly reminders, or a specific dental treatment.</p>
              <button type="button" class="btn btn-primary" id="cmpEmptyCreateBtn">${iconSvg('plus', 16)}<span>Create First Campaign</span></button>
            </div>
          </div>`
    }
  `;

  const rerender = () => renderCampaignsView(container);

  container.querySelector('#cmpNewBtn')?.addEventListener('click', () => openCampaignFormModal(null, rerender));
  container.querySelector('#cmpEmptyCreateBtn')?.addEventListener('click', () => openCampaignFormModal(null, rerender));

  container.querySelectorAll('[data-select-camp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cmpState.selectedCampaignId = btn.dataset.selectCamp;
      cmpState.selectedPatientId = null;
      rerender();
    });
  });

  container.querySelectorAll('[data-edit-camp]').forEach((btn) => {
    btn.addEventListener('click', () => openCampaignFormModal(btn.dataset.editCamp, rerender));
  });

  container.querySelectorAll('[data-del-camp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Campaign',
        message: 'Delete this recall campaign? Patient records will not be affected.',
        confirmLabel: 'Delete Campaign',
        danger: true,
        onConfirm: () => {
          deleteCampaign(btn.dataset.delCamp);
          showToast('Campaign deleted.', 'info');
          rerender();
        }
      });
    });
  });

  container.querySelectorAll('[data-pick-pat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cmpState.selectedPatientId = btn.dataset.pickPat;
      rerender();
    });
  });

  container.querySelectorAll('[data-camp-pat-status]').forEach((sel) => {
    sel.addEventListener('change', () => {
      if (!activeCampaign) return;
      setCampaignPatientStatus(activeCampaign.id, sel.dataset.campPatStatus, sel.value);
      showToast(`Updated campaign tracking to ${sel.value}.`, 'success');
      rerender();
    });
  });

  const tplSelect = container.querySelector('#genTemplateSelect');
  const msgEditor = container.querySelector('#genMessageEditor');
  const waLink = container.querySelector('#genWaOpenLink');

  const syncWaLink = () => {
    if (waLink && selectedPatient && msgEditor) {
      waLink.setAttribute('href', buildWhatsAppUrl(selectedPatient.mobile, msgEditor.value));
    }
  };

  tplSelect?.addEventListener('change', () => {
    const chosen = templates.find((t) => t.id === tplSelect.value);
    if (chosen && selectedPatient && msgEditor) {
      msgEditor.value = renderRecallTemplate(chosen.body, selectedPatient, settings);
      syncWaLink();
    }
  });

  msgEditor?.addEventListener('input', syncWaLink);

  container.querySelector('#genCopyBtn')?.addEventListener('click', async () => {
    if (!msgEditor) return;
    const ok = await copyToClipboard(msgEditor.value);
    showToast(ok ? 'WhatsApp message copied.' : 'Failed to copy message.', ok ? 'success' : 'error');
  });

  container.querySelector('#genMarkContactedBtn')?.addEventListener('click', () => {
    if (!activeCampaign || !selectedPatient) return;
    setCampaignPatientStatus(activeCampaign.id, selectedPatient.id, 'Contacted');
    showToast(`${selectedPatient.fullName} logged as Contacted.`, 'success');
    rerender();
  });
}
