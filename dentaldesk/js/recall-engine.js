import { addDays, addMonths, diffDays, formatDate, formatRelativeDays, todayISO } from './utils.js';
import { iconSvg } from './icons.js';

export const RECALL_STATUS = {
  OVERDUE: 'Overdue',
  DUE_TODAY: 'Due Today',
  DUE_SOON: 'Due Soon',
  UPCOMING: 'Upcoming',
  CONTACTED: 'Contacted',
  COMPLETED: 'Completed'
};

export const RECALL_INTERVAL_OPTIONS = [
  { value: '1m', label: '1 Month', months: 1 },
  { value: '3m', label: '3 Months', months: 3 },
  { value: '6m', label: '6 Months', months: 6 },
  { value: '12m', label: '12 Months', months: 12 },
  { value: 'custom', label: 'Custom Interval', months: null }
];

/**
 * Computes the next recall date given a base visit date, interval key, and optional custom days.
 * @param {string} baseDateISO
 * @param {string} intervalKey
 * @param {number} [customDays=90]
 * @returns {string}
 */
export function calculateNextRecallDate(baseDateISO, intervalKey, customDays = 90) {
  const base = baseDateISO || todayISO();
  const preset = RECALL_INTERVAL_OPTIONS.find((o) => o.value === intervalKey);
  if (preset && preset.months) {
    return addMonths(base, preset.months);
  }
  const safeDays = Math.max(1, Number(customDays) || 90);
  return addDays(base, safeDays);
}

/**
 * Returns human-readable label for a patient's recall interval.
 * @param {string} intervalKey
 * @param {number} [customDays]
 * @returns {string}
 */
export function formatIntervalLabel(intervalKey, customDays) {
  const preset = RECALL_INTERVAL_OPTIONS.find((o) => o.value === intervalKey);
  if (preset && preset.months) return preset.label;
  return `Every ${Math.max(1, Number(customDays) || 90)} days`;
}

/**
 * Intelligent Recall Engine evaluation for a single patient record.
 * Never marks a recall Completed merely because the patient was contacted.
 * @param {Record<string, any>} patient
 * @param {string} [refDate]
 */
export function evaluatePatientRecall(patient, refDate = todayISO()) {
  const daysRemaining = diffDays(patient.nextRecallDate, refDate);

  let dateStatus = RECALL_STATUS.UPCOMING;
  if (daysRemaining < 0) dateStatus = RECALL_STATUS.OVERDUE;
  else if (daysRemaining === 0) dateStatus = RECALL_STATUS.DUE_TODAY;
  else if (daysRemaining <= 7) dateStatus = RECALL_STATUS.DUE_SOON;

  let status = dateStatus;

  if (patient.recallCycleState === RECALL_STATUS.COMPLETED) {
    if (daysRemaining > 7) {
      status = RECALL_STATUS.COMPLETED;
    } else {
      status = dateStatus;
    }
  } else if (patient.recallCycleState === RECALL_STATUS.CONTACTED) {
    status = RECALL_STATUS.CONTACTED;
  }

  let urgencyRank = 4;
  if (status === RECALL_STATUS.OVERDUE) urgencyRank = 0;
  else if (status === RECALL_STATUS.DUE_TODAY) urgencyRank = 1;
  else if (status === RECALL_STATUS.DUE_SOON) urgencyRank = 2;
  else if (status === RECALL_STATUS.CONTACTED) urgencyRank = 3;
  else if (status === RECALL_STATUS.UPCOMING) urgencyRank = 4;
  else if (status === RECALL_STATUS.COMPLETED) urgencyRank = 5;

  const isDueActionable =
    status === RECALL_STATUS.OVERDUE ||
    status === RECALL_STATUS.DUE_TODAY ||
    status === RECALL_STATUS.DUE_SOON ||
    status === RECALL_STATUS.CONTACTED;

  return {
    status,
    dateStatus,
    daysRemaining,
    relativeLabel: formatRelativeDays(daysRemaining),
    urgencyRank,
    isDueActionable
  };
}

/**
 * Computes a transparent, deterministic Recall Priority Score (0-100)
 * explaining why a patient ranks high/medium/low without fake AI claims.
 * @param {Record<string, any>} patient
 * @param {Array<Record<string, any>>} [followups=[]]
 * @param {string} [refDate]
 * @returns {{ score: number, level: 'High'|'Medium'|'Low', reasons: string[] }}
 */
export function computeRecallPriority(patient, followups = [], refDate = todayISO()) {
  const evalRes = evaluatePatientRecall(patient, refDate);
  if (evalRes.status === RECALL_STATUS.COMPLETED) {
    return { score: 0, level: 'Low', reasons: ['Recall cycle completed'] };
  }

  let score = 0;
  const reasons = [];

  // 1. Schedule / Overdue urgency (up to 55 pts)
  if (evalRes.daysRemaining < 0) {
    const daysOver = Math.abs(evalRes.daysRemaining);
    const pts = Math.min(55, 28 + daysOver * 2);
    score += pts;
    reasons.push(`+${pts} pts (${daysOver}d overdue)`);
  } else if (evalRes.daysRemaining === 0) {
    score += 36;
    reasons.push('+36 pts (due today)');
  } else if (evalRes.daysRemaining <= 7) {
    const pts = Math.max(16, 30 - evalRes.daysRemaining * 2);
    score += pts;
    reasons.push(`+${pts} pts (due in ${evalRes.daysRemaining}d)`);
  } else {
    score += 5;
    reasons.push('+5 pts (upcoming window)');
  }

  // 2. Contact attempts logged (up to 20 pts if never contacted while due/overdue)
  const contactAttempts = (patient.recallHistory || []).filter((h) => h.action === 'Contacted').length;
  if (evalRes.daysRemaining <= 7) {
    if (contactAttempts === 0) {
      score += 20;
      reasons.push('+20 pts (0 outreach attempts)');
    } else if (contactAttempts === 1) {
      score += 10;
      reasons.push('+10 pts (1 prior contact, awaiting visit)');
    } else {
      score += 6;
      reasons.push(`+6 pts (${contactAttempts} prior contacts, unbooked)`);
    }
  }

  // 3. Follow-up task pressure (up to 15 pts)
  const patientFUs = followups.filter((f) => f.patientId === patient.id && f.status !== 'Completed');
  const hasOverdueFU = patientFUs.some((f) => diffDays(f.dueDate, refDate) < 0);
  if (hasOverdueFU) {
    score += 15;
    reasons.push('+15 pts (overdue follow-up task)');
  } else if (patientFUs.length > 0) {
    score += 8;
    reasons.push('+8 pts (pending follow-up task)');
  }

  // 4. Patient care tier (up to 10 pts)
  if (patient.patientStatus === 'Needs Special Care') {
    score += 10;
    reasons.push('+10 pts (Special Care profile)');
  } else if (patient.patientStatus === 'VIP') {
    score += 6;
    reasons.push('+6 pts (VIP tier)');
  }

  const bounded = Math.min(100, Math.max(0, score));
  const level = bounded >= 60 ? 'High' : bounded >= 32 ? 'Medium' : 'Low';
  return { score: bounded, level, reasons };
}

/**
 * Computes illustrative potential treatment value for Recall Revenue Opportunity Calculator.
 * @param {Array<Record<string, any>>} patients
 * @param {number} avgTreatmentValue
 * @param {boolean} [includeDueSoon=false]
 * @param {string} [refDate]
 */
export function computeRecallRevenueOpportunity(
  patients,
  avgTreatmentValue = 1500,
  includeDueSoon = false,
  refDate = todayISO()
) {
  const safeAvg = Math.max(0, Number(avgTreatmentValue) || 0);
  let overdueCount = 0;
  let dueThisWeekCount = 0;
  let contactedUnbookedCount = 0;

  for (const p of patients) {
    const ev = evaluatePatientRecall(p, refDate);
    if (ev.status === RECALL_STATUS.OVERDUE) overdueCount++;
    else if (ev.status === RECALL_STATUS.DUE_TODAY || ev.status === RECALL_STATUS.DUE_SOON) dueThisWeekCount++;
    else if (ev.status === RECALL_STATUS.CONTACTED) contactedUnbookedCount++;
  }

  const eligibleCount = includeDueSoon
    ? overdueCount + dueThisWeekCount + contactedUnbookedCount
    : overdueCount;

  return {
    overdueCount,
    dueThisWeekCount,
    contactedUnbookedCount,
    eligibleCount,
    avgTreatmentValue: safeAvg,
    illustrativeTotal: eligibleCount * safeAvg
  };
}

/**
 * Returns semantic class and icon HTML for a recall status (never hue-only).
 * @param {string} status
 * @returns {{ className: string, icon: string }}
 */
export function getRecallStatusBadgeProps(status) {
  switch (status) {
    case RECALL_STATUS.OVERDUE:
      return { className: 'status-overdue', icon: iconSvg('alertCircle', 13) };
    case RECALL_STATUS.DUE_TODAY:
      return { className: 'status-due-today', icon: iconSvg('clock', 13) };
    case RECALL_STATUS.DUE_SOON:
      return { className: 'status-due-soon', icon: iconSvg('radar', 13) };
    case RECALL_STATUS.CONTACTED:
      return { className: 'status-contacted', icon: iconSvg('message', 13) };
    case RECALL_STATUS.COMPLETED:
      return { className: 'status-completed', icon: iconSvg('checkCircle', 13) };
    default:
      return { className: 'status-upcoming', icon: iconSvg('calendar', 13) };
  }
}

/**
 * Renders HTML for a semantic status label with icon + text.
 * @param {string} status
 * @returns {string}
 */
export function renderRecallStatusLabel(status) {
  const { className, icon } = getRecallStatusBadgeProps(status);
  return `<span class="status-label ${className}">${icon}<span>${status}</span></span>`;
}

/**
 * Interpolates a clinic WhatsApp/recall message template with patient & clinic fields.
 * @param {string} template
 * @param {Record<string, any>} patient
 * @param {Record<string, any>} settings
 * @returns {string}
 */
export function renderRecallTemplate(template, patient, settings) {
  const clinicName = settings?.clinicName || 'ShrikantAI Dental Clinic';
  const clinicPhone = settings?.clinicPhone || '';
  const values = {
    '{patient_name}': patient?.fullName || 'Patient',
    '{clinic_name}': clinicName,
    '{clinic_phone}': clinicPhone,
    '{treatment_type}': patient?.treatmentType || 'Dental Check-up',
    '{recall_date}': formatDate(patient?.nextRecallDate),
    '{dentist_name}': patient?.dentistName || 'Dr. Shrikant'
  };

  let output = template || '';
  for (const [token, val] of Object.entries(values)) {
    output = output.split(token).join(val);
  }
  return output;
}

/**
 * Computes real-time clinic KPI metrics directly from stored records.
 * @param {Array<Record<string, any>>} patients
 * @param {Array<Record<string, any>>} followups
 * @param {string} [refDate]
 */
export function computeClinicMetrics(patients, followups, refDate = todayISO()) {
  let dueToday = 0;
  let dueSoon = 0;
  let overdue = 0;
  let upcoming = 0;
  let contacted = 0;
  let completed = 0;

  for (const p of patients) {
    const evalRes = evaluatePatientRecall(p, refDate);
    if (evalRes.status === RECALL_STATUS.OVERDUE) overdue++;
    else if (evalRes.status === RECALL_STATUS.DUE_TODAY) dueToday++;
    else if (evalRes.status === RECALL_STATUS.DUE_SOON) dueSoon++;
    else if (evalRes.status === RECALL_STATUS.UPCOMING) upcoming++;
    else if (evalRes.status === RECALL_STATUS.CONTACTED) contacted++;
    else if (evalRes.status === RECALL_STATUS.COMPLETED) completed++;
  }

  const dueForRecall = overdue + dueToday + dueSoon;
  const pendingFollowups = followups.filter((f) => f.status !== 'Completed').length;
  const overdueFollowups = followups.filter((f) => f.status !== 'Completed' && diffDays(f.dueDate, refDate) < 0).length;
  const completedFollowups = followups.filter((f) => f.status === 'Completed').length;

  const conversionDenominator = dueForRecall + contacted + completed;
  const conversionRate = conversionDenominator > 0
    ? Math.round((completed / conversionDenominator) * 100)
    : 0;

  return {
    totalPatients: patients.length,
    dueForRecall,
    dueToday,
    dueSoon,
    overdue,
    upcoming,
    contacted,
    completed,
    pendingFollowups,
    overdueFollowups,
    completedFollowups,
    conversionRate
  };
}
