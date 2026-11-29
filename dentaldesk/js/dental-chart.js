import { iconSvg } from './icons.js';
import { getSettings } from './storage.js';
import { closeModal, escapeHtml, formatCurrency, formatDate, openModal } from './utils.js';

/**
 * Standard FDI adult tooth metadata (32 permanent teeth).
 * Arch layout follows clinical odontogram convention:
 * Viewer Left = Patient Right (Q1: 18–11, Q4: 48–41)
 * Viewer Right = Patient Left (Q2: 21–28, Q3: 31–38)
 */
const TOOTH_BASE_DEFS = [
  { pos: 1, kind: 'incisor', label: 'Central Incisor', w: 21, h: 23, dx: 17, yUp: 50, rot: 4 },
  { pos: 2, kind: 'incisor', label: 'Lateral Incisor', w: 19, h: 22, dx: 44, yUp: 54, rot: 12 },
  { pos: 3, kind: 'canine', label: 'Canine', w: 21, h: 23, dx: 71, yUp: 63, rot: 22 },
  { pos: 4, kind: 'premolar', label: 'First Premolar', w: 22, h: 21, dx: 98, yUp: 77, rot: 34 },
  { pos: 5, kind: 'premolar', label: 'Second Premolar', w: 22, h: 21, dx: 124, yUp: 95, rot: 47 },
  { pos: 6, kind: 'molar', label: 'First Molar', w: 25, h: 23, dx: 149, yUp: 118, rot: 62 },
  { pos: 7, kind: 'molar', label: 'Second Molar', w: 24, h: 22, dx: 171, yUp: 144, rot: 74 },
  { pos: 8, kind: 'molar', label: 'Third Molar (Wisdom)', w: 23, h: 21, dx: 189, yUp: 171, rot: 84 }
];

const CENTER_X = 270;
const UPPER_REF_Y = 186;
const LOWER_REF_Y = 210;
const LOWER_MIRROR_SUM = 396;

/** @type {Array<{ fdi: string, quadrant: number, arch: 'Upper'|'Lower', side: 'Right'|'Left', kind: string, name: string, shortName: string, x: number, y: number, w: number, h: number, rot: number, labelX: number, labelY: number }>} */
export const ADULT_ARCH_TEETH = (() => {
  const list = [];

  const pushTooth = (quadrant, arch, side, def) => {
    const fdi = `${quadrant}${def.pos}`;
    const isRightSide = side === 'Right';
    const x = isRightSide ? CENTER_X - def.dx : CENTER_X + def.dx;
    const y = arch === 'Upper' ? def.yUp : LOWER_MIRROR_SUM - def.yUp;

    // Orient tooth angle tangent to arch curve
    let rot = 0;
    if (arch === 'Upper') {
      rot = isRightSide ? -def.rot : def.rot;
    } else {
      rot = isRightSide ? def.rot : -def.rot;
    }

    // Place FDI label radially outside the arch
    const refY = arch === 'Upper' ? UPPER_REF_Y : LOWER_REF_Y;
    const vx = x - CENTER_X;
    const vy = y - refY;
    const mag = Math.hypot(vx, vy) || 1;
    const offset = 23;
    const labelX = Math.round((x + (vx / mag) * offset) * 10) / 10;
    const labelY = Math.round((y + (vy / mag) * offset) * 10) / 10;

    list.push({
      fdi,
      quadrant,
      arch,
      side,
      kind: def.kind,
      name: `${arch} ${side} ${def.label}`,
      shortName: def.label,
      x,
      y,
      w: def.w,
      h: def.h,
      rot,
      labelX,
      labelY
    });
  };

  // Q1: Upper Right (18..11)
  for (let i = TOOTH_BASE_DEFS.length - 1; i >= 0; i--) {
    pushTooth(1, 'Upper', 'Right', TOOTH_BASE_DEFS[i]);
  }
  // Q2: Upper Left (21..28)
  for (let i = 0; i < TOOTH_BASE_DEFS.length; i++) {
    pushTooth(2, 'Upper', 'Left', TOOTH_BASE_DEFS[i]);
  }
  // Q4: Lower Right (48..41)
  for (let i = TOOTH_BASE_DEFS.length - 1; i >= 0; i--) {
    pushTooth(4, 'Lower', 'Right', TOOTH_BASE_DEFS[i]);
  }
  // Q3: Lower Left (31..38)
  for (let i = 0; i < TOOTH_BASE_DEFS.length; i++) {
    pushTooth(3, 'Lower', 'Left', TOOTH_BASE_DEFS[i]);
  }

  return list;
})();

const TOOTH_LOOKUP = new Map(ADULT_ARCH_TEETH.map((t) => [t.fdi, t]));

/**
 * Returns anatomical tooth metadata for a valid FDI number (11-18, 21-28, 31-38, 41-48).
 * @param {string} fdi
 */
export function getToothMetadata(fdi) {
  return TOOTH_LOOKUP.get(String(fdi || '').trim()) || null;
}

/**
 * Formats select options for tooth selection dropdowns.
 * @param {string} [selectedTooth='']
 * @returns {string}
 */
export function renderToothSelectOptions(selectedTooth = '') {
  const normalized = String(selectedTooth || '').trim();
  const groups = [
    { label: 'Upper Right (Q1: 18–11)', items: ADULT_ARCH_TEETH.filter((t) => t.quadrant === 1) },
    { label: 'Upper Left (Q2: 21–28)', items: ADULT_ARCH_TEETH.filter((t) => t.quadrant === 2) },
    { label: 'Lower Left (Q3: 31–38)', items: ADULT_ARCH_TEETH.filter((t) => t.quadrant === 3) },
    { label: 'Lower Right (Q4: 48–41)', items: ADULT_ARCH_TEETH.filter((t) => t.quadrant === 4) }
  ];

  return [
    `<option value="" ${!normalized || normalized === 'Full Arch' ? 'selected' : ''}>Full Arch / General Care</option>`,
    ...groups.map(
      (g) => `
      <optgroup label="${escapeHtml(g.label)}">
        ${g.items
          .map(
            (t) =>
              `<option value="${t.fdi}" ${normalized === t.fdi ? 'selected' : ''}>#${t.fdi} · ${escapeHtml(t.name)}</option>`
          )
          .join('')}
      </optgroup>
    `
    )
  ].join('');
}

const FDI_REGEX = /^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$/;

/**
 * Extracts valid FDI tooth numbers from explicit fields or clinical text (e.g., "#36", "Tooth 14, 15").
 * Carefully ignores dates, prices, and general numbers.
 * @param {string} rawText
 * @returns {string[]}
 */
export function extractToothNumbers(rawText) {
  const s = String(rawText || '').trim();
  if (!s) return [];

  const found = new Set();

  // Direct FDI token or comma/slash/dash-separated FDI list (e.g., "36" or "24, 25, 26")
  if (/^(?:#?\s*(?:1[1-8]|2[1-8]|3[1-8]|4[1-8])(?:\s*[,/&]\s*#?(?:1[1-8]|2[1-8]|3[1-8]|4[1-8]))*)$/.test(s)) {
    const matches = s.match(/(?:1[1-8]|2[1-8]|3[1-8]|4[1-8])/g) || [];
    matches.forEach((m) => {
      if (FDI_REGEX.test(m)) found.add(m);
    });
    return Array.from(found);
  }

  // Explicit "#36" mentions in notes/diagnosis
  const hashMatches = s.matchAll(/#\s*(1[1-8]|2[1-8]|3[1-8]|4[1-8])\b/g);
  for (const m of hashMatches) {
    found.add(m[1]);
  }

  // "Tooth 36" / "Teeth 14, 15" mentions
  const wordMatches = s.matchAll(/\bteeth?\s*(?:#?\s*(1[1-8]|2[1-8]|3[1-8]|4[1-8]))(?:\s*(?:,|&|and|\/)\s*#?(1[1-8]|2[1-8]|3[1-8]|4[1-8]))*/gi);
  for (const m of wordMatches) {
    const sub = m[0].match(/\b(1[1-8]|2[1-8]|3[1-8]|4[1-8])\b/g) || [];
    sub.forEach((code) => {
      if (FDI_REGEX.test(code)) found.add(code);
    });
  }

  return Array.from(found);
}

/**
 * Builds the unified dental arch treatment plan model for a patient.
 * Classifies care into Existing (Completed) vs. Proposed (Planned / In Progress) plus clinical observations.
 * @param {any} patient
 * @param {Array<any>} treatments
 * @param {Array<any>} clinicalRecords
 */
export function buildPatientDentalPlanModel(patient, treatments = [], clinicalRecords = []) {
  /** @type {Record<string, { fdi: string, meta: any, existing: any[], inProgress: any[], proposed: any[], findings: any[], state: string }>} */
  const toothMap = {};

  ADULT_ARCH_TEETH.forEach((meta) => {
    toothMap[meta.fdi] = {
      fdi: meta.fdi,
      meta,
      existing: [],
      inProgress: [],
      proposed: [],
      findings: [],
      state: 'healthy'
    };
  });

  const existingList = [];
  const proposedList = [];
  const fullArchExisting = [];
  const fullArchProposed = [];

  treatments.forEach((trt) => {
    const explicitTeeth = extractToothNumbers(trt.toothNumber || '');
    const noteTeeth = explicitTeeth.length ? [] : extractToothNumbers(`${trt.treatmentName || ''} ${trt.notes || ''}`);
    const mappedTeeth = explicitTeeth.length ? explicitTeeth : noteTeeth;

    const enriched = {
      ...trt,
      mappedTeeth,
      isFullArch: mappedTeeth.length === 0
    };

    if (trt.status === 'Completed') {
      existingList.push(enriched);
      if (mappedTeeth.length) {
        mappedTeeth.forEach((fdi) => toothMap[fdi]?.existing.push(enriched));
      } else {
        fullArchExisting.push(enriched);
      }
    } else if (trt.status === 'In Progress') {
      proposedList.push(enriched);
      if (mappedTeeth.length) {
        mappedTeeth.forEach((fdi) => toothMap[fdi]?.inProgress.push(enriched));
      } else {
        fullArchProposed.push(enriched);
      }
    } else {
      // Planned
      proposedList.push(enriched);
      if (mappedTeeth.length) {
        mappedTeeth.forEach((fdi) => toothMap[fdi]?.proposed.push(enriched));
      } else {
        fullArchProposed.push(enriched);
      }
    }
  });

  // Extract clinical diagnosis findings for teeth so clinical context shows on the arch
  clinicalRecords.forEach((rx) => {
    const rxTeeth = extractToothNumbers(`${rx.diagnosis || ''} ${rx.treatmentNotes || ''}`);
    rxTeeth.forEach((fdi) => {
      toothMap[fdi]?.findings.push(rx);
    });
  });

  // Compute tooth visual state
  Object.values(toothMap).forEach((entry) => {
    const hasExisting = entry.existing.length > 0;
    const hasInProgress = entry.inProgress.length > 0;
    const hasProposed = entry.proposed.length > 0;
    const hasPendingWork = hasInProgress || hasProposed;

    if (hasExisting && hasPendingWork) {
      entry.state = 'both';
    } else if (hasInProgress) {
      entry.state = 'in-progress';
    } else if (hasProposed) {
      entry.state = 'proposed';
    } else if (hasExisting) {
      entry.state = 'existing';
    } else if (entry.findings.length > 0) {
      entry.state = 'finding';
    } else {
      entry.state = 'healthy';
    }
  });

  const existingValue = existingList.reduce((sum, t) => sum + (Number(t.fee) || 0), 0);
  const proposedValue = proposedList.reduce((sum, t) => sum + (Number(t.fee) || 0), 0);
  const totalCount = existingList.length + proposedList.length;
  const completionPct = totalCount > 0 ? Math.round((existingList.length / totalCount) * 100) : 0;

  // Pick a smart default tooth to focus when opening the chart
  const activeTeeth = Object.values(toothMap).filter((t) => t.state !== 'healthy');
  const defaultSelectedTooth =
    activeTeeth.find((t) => t.state === 'in-progress' || t.state === 'proposed' || t.state === 'both')?.fdi ||
    activeTeeth[0]?.fdi ||
    '';

  return {
    patient,
    toothMap,
    existingList,
    proposedList,
    fullArchExisting,
    fullArchProposed,
    existingValue,
    proposedValue,
    totalCount,
    completionPct,
    activeTeethCount: activeTeeth.length,
    defaultSelectedTooth
  };
}

/**
 * Generates an anatomical crown SVG path centered at (0,0) for a given tooth type.
 * @param {string} kind
 * @param {number} w
 * @param {number} h
 */
function toothSilhouettePath(kind, w, h) {
  const hw = w / 2;
  const hh = h / 2;

  if (kind === 'molar') {
    // Broad rounded rectangular molar crown with subtle cusp indentation
    const r = 5;
    return [
      `M ${-hw + r} ${-hh}`,
      `Q 0 ${-hh + 2.2} ${hw - r} ${-hh}`,
      `Q ${hw} ${-hh} ${hw} ${-hh + r}`,
      `L ${hw} ${hh - r}`,
      `Q ${hw} ${hh} ${hw - r} ${hh}`,
      `Q 0 ${hh - 2.2} ${-hw + r} ${hh}`,
      `Q ${-hw} ${hh} ${-hw} ${hh - r}`,
      `L ${-hw} ${-hh + r}`,
      `Q ${-hw} ${-hh} ${-hw + r} ${-hh}`,
      'Z'
    ].join(' ');
  }

  if (kind === 'premolar') {
    const r = 6;
    return [
      `M ${-hw + r} ${-hh}`,
      `L ${hw - r} ${-hh}`,
      `Q ${hw} ${-hh} ${hw} ${-hh + r}`,
      `L ${hw} ${hh - r}`,
      `Q ${hw} ${hh} ${hw - r} ${hh}`,
      `L ${-hw + r} ${hh}`,
      `Q ${-hw} ${hh} ${-hw} ${hh - r}`,
      `L ${-hw} ${-hh + r}`,
      `Q ${-hw} ${-hh} ${-hw + r} ${-hh}`,
      'Z'
    ].join(' ');
  }

  if (kind === 'canine') {
    // Tapered cusp silhouette
    return [
      `M 0 ${-hh}`,
      `Q ${hw} ${-hh + 4} ${hw} 2`,
      `Q ${hw} ${hh} 0 ${hh}`,
      `Q ${-hw} ${hh} ${-hw} 2`,
      `Q ${-hw} ${-hh + 4} 0 ${-hh}`,
      'Z'
    ].join(' ');
  }

  // Incisor: rounded wedge
  const r = 5.5;
  return [
    `M ${-hw + r} ${-hh}`,
    `L ${hw - r} ${-hh}`,
    `Q ${hw} ${-hh} ${hw} ${-hh + r}`,
    `L ${hw - 1.5} ${hh - r}`,
    `Q ${hw - 1.5} ${hh} 0 ${hh}`,
    `Q ${-hw + 1.5} ${hh} ${-hw + 1.5} ${hh - r}`,
    `L ${-hw} ${-hh + r}`,
    `Q ${-hw} ${-hh} ${-hw + r} ${-hh}`,
    'Z'
  ].join(' ');
}

function getEffectiveToothState(entry, filterMode) {
  if (filterMode === 'existing') {
    return entry.existing.length > 0 ? 'existing' : 'healthy';
  }
  if (filterMode === 'proposed') {
    if (entry.inProgress.length > 0) return 'in-progress';
    if (entry.proposed.length > 0) return 'proposed';
    return 'healthy';
  }
  return entry.state;
}

/**
 * Renders the interactive SVG Upper & Lower Dental Arch Odontogram.
 * @param {ReturnType<typeof buildPatientDentalPlanModel>} model
 * @param {{ selectedTooth?: string, filterMode?: 'all'|'existing'|'proposed', interactive?: boolean }} [opts]
 * @returns {string}
 */
export function renderDentalArchSvg(model, { selectedTooth = '', filterMode = 'all', interactive = true } = {}) {
  const teethNodes = ADULT_ARCH_TEETH.map((meta) => {
    const entry = model.toothMap[meta.fdi];
    const effState = getEffectiveToothState(entry, filterMode);
    const isSelected = selectedTooth === meta.fdi;
    const crownPath = toothSilhouettePath(meta.kind, meta.w, meta.h);
    const countTotal = entry.existing.length + entry.inProgress.length + entry.proposed.length;

    const ariaParts = [`Tooth ${meta.fdi} ${meta.name}`];
    if (entry.existing.length) ariaParts.push(`${entry.existing.length} existing`);
    if (entry.proposed.length || entry.inProgress.length) {
      ariaParts.push(`${entry.proposed.length + entry.inProgress.length} proposed`);
    }

    const attrs = interactive
      ? `role="button" tabindex="0" data-arch-tooth="${meta.fdi}" aria-label="${escapeHtml(ariaParts.join(', '))}" aria-pressed="${isSelected ? 'true' : 'false'}"`
      : '';

    return `
      <g class="arch-tooth state-${effState} ${isSelected ? 'is-selected' : ''}" ${attrs}>
        <g transform="translate(${meta.x}, ${meta.y}) rotate(${meta.rot})">
          ${
            effState === 'both'
              ? `<path d="${crownPath}" class="tooth-dual-halo" />`
              : ''
          }
          <path d="${crownPath}" class="tooth-crown" />
          ${
            meta.kind === 'molar' || meta.kind === 'premolar'
              ? `<line x1="${-meta.w * 0.22}" y1="0" x2="${meta.w * 0.22}" y2="0" class="tooth-fissure" />`
              : ''
          }
          ${
            countTotal > 1
              ? `<text x="0" y="3" text-anchor="middle" class="tooth-count-text">${countTotal}</text>`
              : ''
          }
        </g>
        <text x="${meta.labelX}" y="${meta.labelY + 3.5}" text-anchor="middle" class="tooth-fdi-label">${meta.fdi}</text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 540 396" class="dental-arch-svg" role="img" aria-label="Adult dental arch treatment chart">
      <!-- Subtle arch curve guides -->
      <path d="M 80 175 Q 88 46 270 46 Q 452 46 460 175" class="arch-guide-curve" />
      <path d="M 80 221 Q 88 350 270 350 Q 452 350 460 221" class="arch-guide-curve" />

      <!-- Clinical Midline & Occlusal Axis -->
      <line x1="270" y1="22" x2="270" y2="374" class="arch-axis-line" />
      <line x1="48" y1="198" x2="492" y2="198" class="arch-axis-line" />

      <!-- Orientation Markers -->
      <text x="24" y="202" text-anchor="middle" class="arch-side-tag">R</text>
      <text x="516" y="202" text-anchor="middle" class="arch-side-tag">L</text>
      <text x="270" y="138" text-anchor="middle" class="arch-region-label">UPPER ARCH (MAXILLARY)</text>
      <text x="270" y="266" text-anchor="middle" class="arch-region-label">LOWER ARCH (MANDIBULAR)</text>

      <!-- 32 Interactive Anatomical Teeth -->
      ${teethNodes}
    </svg>
  `;
}

function renderSelectedToothPanel(model, selectedTooth, { interactive = true } = {}) {
  if (!selectedTooth || !model.toothMap[selectedTooth]) {
    return `
      <div class="arch-inspector-empty">
        <div style="font-weight:600; color:var(--text-primary);">Select any tooth on the arch</div>
        <p style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
          Click a tooth (#18–#48) to review existing dental work, discuss proposed procedures with the patient, or assign a new treatment directly to that tooth.
        </p>
      </div>
    `;
  }

  const entry = model.toothMap[selectedTooth];
  const { meta, existing, inProgress, proposed, findings } = entry;
  const allProposed = [...inProgress, ...proposed];

  return `
    <div class="arch-inspector-card">
      <div class="arch-inspector-head">
        <div>
          <div style="font-size:14px; font-weight:700; color:var(--text-primary);">
            <span class="mono">#${escapeHtml(meta.fdi)}</span> · ${escapeHtml(meta.name)}
          </div>
          <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">
            ${existing.length} existing · ${allProposed.length} proposed${findings.length ? ` · ${findings.length} clinical note${findings.length > 1 ? 's' : ''}` : ''}
          </div>
        </div>
        ${
          interactive
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px;">
                <button type="button" class="btn btn-sm btn-primary" data-arch-add-tooth="${escapeHtml(meta.fdi)}" data-arch-add-status="Planned">
                  ${iconSvg('plus', 13)}<span>Propose</span>
                </button>
                <button type="button" class="btn btn-sm btn-secondary" data-arch-add-tooth="${escapeHtml(meta.fdi)}" data-arch-add-status="Completed">
                  ${iconSvg('check', 13)}<span>Log Existing</span>
                </button>
              </div>`
            : ''
        }
      </div>

      <div class="arch-inspector-cols">
        <div class="arch-inspector-col">
          <div class="arch-col-kicker is-existing">Existing & Completed</div>
          ${
            existing.length
              ? `<div class="arch-item-list">
                  ${existing
                    .map(
                      (t) => `
                    <div class="arch-item-row">
                      <div style="min-width:0; flex:1;">
                        <div style="font-size:13px; font-weight:600; color:var(--text-primary);">${escapeHtml(t.treatmentName)}</div>
                        <div style="font-size:12px; color:var(--text-muted);">
                          <span class="mono">${escapeHtml(formatDate(t.date))}</span> · ${escapeHtml(t.dentistName || 'Clinician')} · <span class="mono">${escapeHtml(formatCurrency(t.fee))}</span>
                        </div>
                        ${t.notes ? `<div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">${escapeHtml(t.notes)}</div>` : ''}
                      </div>
                      ${
                        interactive
                          ? `<button type="button" class="icon-btn" title="Edit record" data-arch-edit-trt="${escapeHtml(t.id)}">${iconSvg('edit', 14)}</button>`
                          : ''
                      }
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : `<div style="font-size:12px; color:var(--text-muted);">No completed restorations recorded on #${escapeHtml(meta.fdi)}.</div>`
          }
        </div>

        <div class="arch-inspector-col">
          <div class="arch-col-kicker is-proposed">Proposed & Active Plan</div>
          ${
            allProposed.length
              ? `<div class="arch-item-list">
                  ${allProposed
                    .map(
                      (t) => `
                    <div class="arch-item-row">
                      <div style="min-width:0; flex:1;">
                        <div style="font-size:13px; font-weight:600; color:var(--text-primary);">
                          ${escapeHtml(t.treatmentName)}
                          <span style="font-weight:500; font-size:11px; color:${t.status === 'In Progress' ? 'var(--warning-text)' : 'var(--primary)'};"> · ${escapeHtml(t.status)}</span>
                        </div>
                        <div style="font-size:12px; color:var(--text-muted);">
                          <span class="mono">${escapeHtml(formatDate(t.date))}</span> · ${escapeHtml(t.dentistName || 'Clinician')} · <span class="mono" style="font-weight:600;">${escapeHtml(formatCurrency(t.fee))}</span>
                        </div>
                        ${t.notes ? `<div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">${escapeHtml(t.notes)}</div>` : ''}
                      </div>
                      ${
                        interactive
                          ? `<button type="button" class="icon-btn" title="Edit proposed treatment" data-arch-edit-trt="${escapeHtml(t.id)}">${iconSvg('edit', 14)}</button>`
                          : ''
                      }
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : `<div style="font-size:12px; color:var(--text-muted);">No proposed procedures on #${escapeHtml(meta.fdi)}.</div>`
          }
          ${
            findings.length
              ? `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-hairline);">
                  <div style="font-size:11px; font-weight:600; color:var(--text-muted); margin-bottom:3px;">Clinical Observation</div>
                  ${findings
                    .map(
                      (r) =>
                        `<div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(r.diagnosis)} <span class="mono" style="color:var(--text-muted);">(${escapeHtml(formatDate(r.visitDate))})</span></div>`
                    )
                    .join('')}
                </div>`
              : ''
          }
        </div>
      </div>
    </div>
  `;
}

function renderComparisonColumn(items, { emptyText, isProposed, interactive = true }) {
  if (!items.length) {
    return `<p style="font-size:12.5px; color:var(--text-muted); margin:0;">${escapeHtml(emptyText)}</p>`;
  }

  return `
    <div class="plan-compare-list">
      ${items
        .map((t) => {
          const toothTag = t.mappedTeeth?.length
            ? t.mappedTeeth.map((f) => `#${f}`).join(', ')
            : 'Full Arch';
          return `
            <div class="plan-compare-row">
              <div style="min-width:0; flex:1;">
                <div class="plan-compare-title">
                  <span class="mono plan-tooth-code">${escapeHtml(toothTag)}</span>
                  <span>${escapeHtml(t.treatmentName)}</span>
                </div>
                <div class="plan-compare-meta">
                  <span>${escapeHtml(t.status)}</span>
                  <span>·</span>
                  <span class="mono">${escapeHtml(formatDate(t.date))}</span>
                  ${t.dentistName ? `<span>·</span><span>${escapeHtml(t.dentistName)}</span>` : ''}
                </div>
                ${t.notes ? `<div class="plan-compare-note">${escapeHtml(t.notes)}</div>` : ''}
              </div>
              <div class="plan-compare-right">
                <div class="mono" style="font-weight:700; font-size:13px; color:var(--text-primary);">${escapeHtml(formatCurrency(t.fee))}</div>
                ${
                  interactive
                    ? `<div style="display:flex; gap:4px; margin-top:4px; justify-content:flex-end;">
                        ${
                          isProposed
                            ? `<button type="button" class="btn btn-sm btn-accent" style="height:26px; padding:0 8px; font-size:11px;" data-arch-complete-trt="${escapeHtml(t.id)}">Done</button>`
                            : ''
                        }
                        <button type="button" class="icon-btn" style="width:26px; height:26px;" title="Edit treatment" data-arch-edit-trt="${escapeHtml(t.id)}">${iconSvg('edit', 13)}</button>
                      </div>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

/**
 * Renders the complete Visual Treatment Plan Summary (Arch Chart + Inspector + Existing vs Proposed Comparison).
 * @param {ReturnType<typeof buildPatientDentalPlanModel>} model
 * @param {{ selectedTooth?: string, filterMode?: 'all'|'existing'|'proposed' }} [view]
 * @returns {string}
 */
export function renderVisualTreatmentPlanHtml(model, { selectedTooth = '', filterMode = 'all' } = {}) {
  const activeSelected = selectedTooth !== undefined ? selectedTooth : model.defaultSelectedTooth;

  return `
    <div class="visual-plan-wrap" id="visualTreatmentPlanRoot">
      <div class="visual-plan-top">
        <div>
          <h3 class="drawer-section-title" style="margin-bottom:2px;">Visual Treatment Plan</h3>
          <p style="font-size:12px; color:var(--text-muted); margin:0;">
            Click any tooth on the arch to compare existing care with proposed treatments.
          </p>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          <button type="button" class="btn btn-sm btn-secondary" id="vpPrintSummaryBtn">
            ${iconSvg('printer', 14)}<span>Print Plan</span>
          </button>
          <button type="button" class="btn btn-sm btn-primary" id="vpAddTreatmentBtn">
            ${iconSvg('plus', 14)}<span>Add Treatment</span>
          </button>
        </div>
      </div>

      <!-- Patient-Friendly Summary Strip -->
      <div class="visual-plan-metrics">
        <div class="vp-metric">
          <div class="vp-metric-label">Existing / Completed</div>
          <div class="vp-metric-value mono">${model.existingList.length} <span class="vp-metric-sub">(${escapeHtml(formatCurrency(model.existingValue))})</span></div>
        </div>
        <div class="vp-metric">
          <div class="vp-metric-label">Proposed / Active</div>
          <div class="vp-metric-value mono" style="color:var(--primary);">${model.proposedList.length} <span class="vp-metric-sub">(${escapeHtml(formatCurrency(model.proposedValue))})</span></div>
        </div>
        <div class="vp-metric">
          <div class="vp-metric-label">Plan Completion</div>
          <div class="vp-metric-value mono">${model.completionPct}% <span class="vp-metric-sub">(${model.activeTeethCount} teeth mapped)</span></div>
        </div>
      </div>

      <div class="vp-progress-track" aria-label="Treatment plan completion ${model.completionPct}%">
        <div class="vp-progress-fill" style="width:${model.completionPct}%;"></div>
      </div>

      <!-- Filter Bar & Legend -->
      <div class="vp-arch-toolbar">
        <div class="segmented-tabs" role="tablist" aria-label="Filter dental arch view">
          <button type="button" class="seg-tab ${filterMode === 'all' ? 'active' : ''}" data-arch-filter="all">All</button>
          <button type="button" class="seg-tab ${filterMode === 'existing' ? 'active' : ''}" data-arch-filter="existing">Existing</button>
          <button type="button" class="seg-tab ${filterMode === 'proposed' ? 'active' : ''}" data-arch-filter="proposed">Proposed</button>
        </div>
        <div class="arch-legend" aria-label="Dental chart color legend">
          <span class="arch-legend-item"><span class="arch-swatch is-existing"></span>Existing</span>
          <span class="arch-legend-item"><span class="arch-swatch is-proposed"></span>Proposed</span>
          <span class="arch-legend-item"><span class="arch-swatch is-in-progress"></span>In Progress</span>
          <span class="arch-legend-item"><span class="arch-swatch is-finding"></span>Finding</span>
        </div>
      </div>

      <!-- Interactive Dental Arch Diagram -->
      <div class="arch-canvas-shell" id="vpArchCanvasHost">
        ${renderDentalArchSvg(model, { selectedTooth: activeSelected, filterMode, interactive: true })}
      </div>

      <!-- Selected Tooth Detail Inspector -->
      <div id="vpToothInspectorHost">
        ${renderSelectedToothPanel(model, activeSelected, { interactive: true })}
      </div>

      <!-- Side-by-Side Existing vs. Proposed Summary -->
      <div class="plan-compare-grid">
        <div class="plan-compare-col">
          <div class="arch-col-kicker is-proposed" style="margin-bottom:8px;">
            Proposed & Active Plan (${model.proposedList.length})
          </div>
          ${renderComparisonColumn(model.proposedList, {
            emptyText: 'No pending or proposed procedures.',
            isProposed: true,
            interactive: true
          })}
        </div>
        <div class="plan-compare-col">
          <div class="arch-col-kicker is-existing" style="margin-bottom:8px;">
            Existing & Completed Care (${model.existingList.length})
          </div>
          ${renderComparisonColumn(model.existingList, {
            emptyText: 'No completed treatments recorded yet.',
            isProposed: false,
            interactive: true
          })}
        </div>
      </div>
    </div>
  `;
}

/**
 * Opens a clean, printable Chairside / Take-Home Patient Treatment Plan Summary modal.
 * @param {ReturnType<typeof buildPatientDentalPlanModel>} model
 */
export function openTreatmentPlanPrintModal(model) {
  const settings = getSettings();
  const { patient } = model;

  openModal({
    title: `Treatment Plan Summary — ${patient.fullName}`,
    wide: true,
    bodyHtml: `
      <div class="invoice-sheet treatment-plan-print-sheet">
        <div class="invoice-sheet-header">
          <div>
            <div style="font-size:11px; font-weight:700; color:#2563EB; text-transform:uppercase; letter-spacing:0.06em;">
              ${escapeHtml(settings.clinicName || 'ShrikantAI Dental Clinic')}
            </div>
            <h3 style="margin:4px 0 2px; font-size:20px; color:#0F172A;">Visual Dental Treatment Plan</h3>
            <div style="font-size:13px; color:#475569;">
              Patient: <strong>${escapeHtml(patient.fullName)}</strong> · <span class="mono">${escapeHtml(patient.id)}</span> · Dentist: ${escapeHtml(patient.dentistName || 'Clinician')}
            </div>
          </div>
          <div style="text-align:right; font-size:12px; color:#475569;">
            <div>Prepared: <span class="mono">${escapeHtml(formatDate(new Date().toISOString().slice(0, 10)))}</span></div>
            <div style="margin-top:4px;">Proposed Estimate: <strong class="mono" style="color:#0F172A;">${escapeHtml(formatCurrency(model.proposedValue))}</strong></div>
          </div>
        </div>

        <div class="tp-print-arch-wrap">
          ${renderDentalArchSvg(model, { selectedTooth: '', filterMode: 'all', interactive: false })}
          <div class="arch-legend" style="justify-content:center; margin-top:8px;">
            <span class="arch-legend-item"><span class="arch-swatch is-existing"></span>Existing / Completed</span>
            <span class="arch-legend-item"><span class="arch-swatch is-proposed"></span>Proposed</span>
            <span class="arch-legend-item"><span class="arch-swatch is-in-progress"></span>In Progress</span>
            <span class="arch-legend-item"><span class="arch-swatch is-finding"></span>Clinical Observation</span>
          </div>
        </div>

        <div class="plan-compare-grid" style="margin-top:16px;">
          <div class="plan-compare-col">
            <div class="arch-col-kicker is-proposed" style="margin-bottom:8px;">
              Proposed & Active Care (${model.proposedList.length} · ${escapeHtml(formatCurrency(model.proposedValue))})
            </div>
            ${renderComparisonColumn(model.proposedList, {
              emptyText: 'No pending or proposed procedures.',
              isProposed: true,
              interactive: false
            })}
          </div>
          <div class="plan-compare-col">
            <div class="arch-col-kicker is-existing" style="margin-bottom:8px;">
              Existing & Completed Care (${model.existingList.length} · ${escapeHtml(formatCurrency(model.existingValue))})
            </div>
            ${renderComparisonColumn(model.existingList, {
              emptyText: 'No completed treatments recorded yet.',
              isProposed: false,
              interactive: false
            })}
          </div>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="tpPrintCloseBtn">Close</button>
      <button type="button" class="btn btn-primary" id="tpPrintConfirmBtn">${iconSvg('printer', 15)}<span>Print Summary</span></button>
    `,
    onMount: (_, footerEl) => {
      footerEl.querySelector('#tpPrintCloseBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#tpPrintConfirmBtn')?.addEventListener('click', () => window.print());
    }
  });
}

/**
 * Binds interactive dental arch selection, filtering, treatment creation/editing, and print actions.
 * @param {HTMLElement} hostEl
 * @param {{
 *   model: ReturnType<typeof buildPatientDentalPlanModel>,
 *   initialTooth?: string,
 *   initialFilter?: 'all'|'existing'|'proposed',
 *   onAddTreatment: (opts: { toothNumber?: string, status?: string }) => void,
 *   onEditTreatment: (treatmentId: string) => void,
 *   onMarkCompleted: (treatmentId: string) => void,
 *   onStateChange?: (state: { selectedTooth: string, filterMode: 'all'|'existing'|'proposed' }) => void
 * }} handlers
 */
export function mountVisualTreatmentPlan(hostEl, handlers) {
  const root = hostEl.querySelector('#visualTreatmentPlanRoot');
  if (!root) return;

  let selectedTooth = handlers.initialTooth !== undefined ? handlers.initialTooth : handlers.model.defaultSelectedTooth;
  let filterMode = handlers.initialFilter || 'all';

  const syncUi = () => {
    const archHost = root.querySelector('#vpArchCanvasHost');
    const inspectorHost = root.querySelector('#vpToothInspectorHost');

    if (archHost) {
      archHost.innerHTML = renderDentalArchSvg(handlers.model, {
        selectedTooth,
        filterMode,
        interactive: true
      });
    }
    if (inspectorHost) {
      inspectorHost.innerHTML = renderSelectedToothPanel(handlers.model, selectedTooth, { interactive: true });
    }

    root.querySelectorAll('[data-arch-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-arch-filter') === filterMode);
    });

    if (typeof handlers.onStateChange === 'function') {
      handlers.onStateChange({ selectedTooth, filterMode });
    }

    bindDynamicEvents();
  };

  const bindDynamicEvents = () => {
    root.querySelectorAll('[data-arch-tooth]').forEach((node) => {
      const selectTooth = () => {
        const fdi = node.getAttribute('data-arch-tooth') || '';
        selectedTooth = selectedTooth === fdi ? '' : fdi;
        syncUi();
      };
      node.addEventListener('click', selectTooth);
      node.addEventListener('keydown', (e) => {
        const ke = /** @type {KeyboardEvent} */ (e);
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          selectTooth();
        }
      });
    });

    root.querySelectorAll('[data-arch-add-tooth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handlers.onAddTreatment({
          toothNumber: btn.getAttribute('data-arch-add-tooth') || '',
          status: btn.getAttribute('data-arch-add-status') || 'Planned'
        });
      });
    });

    root.querySelectorAll('[data-arch-edit-trt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-arch-edit-trt');
        if (id) handlers.onEditTreatment(id);
      });
    });

    root.querySelectorAll('[data-arch-complete-trt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-arch-complete-trt');
        if (id) handlers.onMarkCompleted(id);
      });
    });
  };

  root.querySelectorAll('[data-arch-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = /** @type {'all'|'existing'|'proposed'} */ (btn.getAttribute('data-arch-filter') || 'all');
      filterMode = next;
      syncUi();
    });
  });

  root.querySelector('#vpAddTreatmentBtn')?.addEventListener('click', () => {
    handlers.onAddTreatment({
      toothNumber: selectedTooth || '',
      status: 'Planned'
    });
  });

  root.querySelector('#vpPrintSummaryBtn')?.addEventListener('click', () => {
    openTreatmentPlanPrintModal(handlers.model);
  });

  bindDynamicEvents();
}
