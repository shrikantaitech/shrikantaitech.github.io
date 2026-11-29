import { iconSvg } from './icons.js';

/**
 * Escapes untrusted strings before inserting into HTML templates.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Returns today's local date as YYYY-MM-DD.
 * @returns {string}
 */
export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD string into a local midnight Date.
 * @param {string} isoStr
 * @returns {Date | null}
 */
export function parseLocalDate(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const parts = isoStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
}

/**
 * Converts a local Date object to YYYY-MM-DD.
 * @param {Date} date
 * @returns {string}
 */
export function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds days to a YYYY-MM-DD string.
 * @param {string} isoStr
 * @param {number} days
 * @returns {string}
 */
export function addDays(isoStr, days) {
  const dt = parseLocalDate(isoStr) || parseLocalDate(todayISO());
  dt.setDate(dt.getDate() + days);
  return toISO(dt);
}

/**
 * Adds months to a YYYY-MM-DD string safely clamping month-end days.
 * @param {string} isoStr
 * @param {number} months
 * @returns {string}
 */
export function addMonths(isoStr, months) {
  const dt = parseLocalDate(isoStr) || parseLocalDate(todayISO());
  const originalDay = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + months);
  const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(originalDay, maxDay));
  return toISO(dt);
}

/**
 * Computes signed day difference (target - base). Negative = past.
 * @param {string} targetISO
 * @param {string} [baseISO]
 * @returns {number}
 */
export function diffDays(targetISO, baseISO = todayISO()) {
  const t = parseLocalDate(targetISO);
  const b = parseLocalDate(baseISO);
  if (!t || !b) return 0;
  return Math.round((t.getTime() - b.getTime()) / 86400000);
}

/**
 * Formats YYYY-MM-DD nicely (e.g., "Nov 29, 2026").
 * @param {string} isoStr
 * @returns {string}
 */
export function formatDate(isoStr) {
  const dt = parseLocalDate(isoStr);
  if (!dt) return 'Not set';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

/**
 * Formats relative day context (e.g., "3d overdue", "Today", "In 5d").
 * @param {number} delta
 * @returns {string}
 */
export function formatRelativeDays(delta) {
  if (delta === 0) return 'Today';
  if (delta < 0) return `${Math.abs(delta)}d overdue`;
  return `In ${delta}d`;
}

/**
 * Normalizes a phone string for tel: links.
 * @param {string} phone
 * @returns {string}
 */
export function sanitizePhoneForTel(phone) {
  if (!phone) return '';
  return String(phone).replace(/[^+\d]/g, '');
}

/**
 * Normalizes a phone string for https://wa.me/<digits> (digits only).
 * Assumes 10-digit numbers without country code default to +91 if Indian mobile, else keeps digits.
 * @param {string} phone
 * @returns {string}
 */
export function sanitizePhoneForWhatsApp(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  return digits;
}

/**
 * Builds a WhatsApp wa.me link with prefilled UTF-8 encoded message.
 * @param {string} phone
 * @param {string} message
 * @returns {string}
 */
export function buildWhatsAppUrl(phone, message) {
  const clean = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message || '');
  return clean ? `https://wa.me/${clean}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Validates basic email format when non-empty.
 * @param {string} email
 * @returns {boolean}
 */
export function isValidEmail(email) {
  if (!email) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

/**
 * Validates phone has at least 7 digits.
 * @param {string} phone
 * @returns {boolean}
 */
export function isValidPhone(phone) {
  if (!phone) return false;
  return String(phone).replace(/\D/g, '').length >= 7;
}

/**
 * Copies text to clipboard with fallback.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Exports an array of objects to a downloaded CSV file.
 * @param {string} filename
 * @param {Array<{key: string, label: string}>} columns
 * @param {Array<Record<string, unknown>>} rows
 */
export function downloadCSV(filename, columns, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = columns.map((c) => escapeCell(c.label)).join(',');
  const bodyLines = rows.map((row) => columns.map((c) => escapeCell(row[c.key])).join(','));
  const csv = [headerLine, ...bodyLines].join('\r\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Downloads a JSON object as a formatted file.
 * @param {string} filename
 * @param {unknown} data
 */
export function downloadJSON(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Debounce helper.
 * @param {Function} fn
 * @param {number} [delay=180]
 */
export function debounce(fn, delay = 180) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Displays a transient toast notification.
 * @param {string} message
 * @param {'info'|'success'|'warning'|'error'} [type='info']
 */
export function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');

  const span = document.createElement('span');
  span.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.style.width = '28px';
  closeBtn.style.height = '28px';
  closeBtn.style.color = '#CBD5E1';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.innerHTML = iconSvg('close', 15);
  closeBtn.addEventListener('click', () => toast.remove());

  toast.appendChild(span);
  toast.appendChild(closeBtn);
  container.appendChild(toast);

  setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, 3600);
}

let activeModalBeforeClose = null;

/**
 * Opens the shared modal dialog.
 * @param {{
 *   title: string,
 *   bodyHtml: string,
 *   footerHtml?: string,
 *   onMount?: (bodyEl: HTMLElement, footerEl: HTMLElement) => void,
 *   onBeforeClose?: (bodyEl: HTMLElement) => void
 * }} opts
 */
export function openModal({ title, bodyHtml, footerHtml = '', onMount, onBeforeClose = null }) {
  const backdrop = document.getElementById('modalBackdrop');
  const titleEl = document.getElementById('modalTitle');
  const bodyEl = document.getElementById('modalBody');
  const footerEl = document.getElementById('modalFooter');
  if (!backdrop || !titleEl || !bodyEl || !footerEl) return;

  activeModalBeforeClose = typeof onBeforeClose === 'function' ? onBeforeClose : null;
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;

  if (footerHtml) {
    footerEl.innerHTML = footerHtml;
    footerEl.hidden = false;
  } else {
    footerEl.innerHTML = '';
    footerEl.hidden = true;
  }

  backdrop.hidden = false;
  document.body.style.overflow = 'hidden';

  if (typeof onMount === 'function') {
    onMount(bodyEl, footerEl);
  }
}

export function closeModal() {
  const backdrop = document.getElementById('modalBackdrop');
  const bodyEl = document.getElementById('modalBody');
  const footerEl = document.getElementById('modalFooter');
  if (!backdrop || backdrop.hidden) return;

  if (typeof activeModalBeforeClose === 'function' && bodyEl) {
    try {
      activeModalBeforeClose(bodyEl);
    } catch {
      // Do not block modal close if draft hook throws
    }
  }
  activeModalBeforeClose = null;

  backdrop.hidden = true;
  if (bodyEl) bodyEl.innerHTML = '';
  if (footerEl) {
    footerEl.innerHTML = '';
    footerEl.hidden = true;
  }
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  if (!drawerBackdrop || drawerBackdrop.hidden) {
    document.body.style.overflow = '';
  }
}

/**
 * Opens a confirmation modal (never uses window.confirm / window.alert).
 * @param {{title: string, message: string, confirmLabel?: string, danger?: boolean, onConfirm: () => void}} opts
 */
export function openConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm
}) {
  openModal({
    title,
    bodyHtml: `<p style="font-size:14px; color:var(--text-secondary); line-height:1.6;">${escapeHtml(message)}</p>`,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="confirmCancelBtn">Cancel</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmAcceptBtn">${escapeHtml(confirmLabel)}</button>
    `,
    onMount: (_, footerEl) => {
      footerEl.querySelector('#confirmCancelBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#confirmAcceptBtn')?.addEventListener('click', () => {
        closeModal();
        onConfirm();
      });
    }
  });
}

/**
 * Opens the right-hand detail drawer.
 * @param {{title: string, subtitle?: string, bodyHtml: string, onMount?: (bodyEl: HTMLElement) => void}} opts
 */
export function openDrawer({ title, subtitle = '', bodyHtml, onMount }) {
  const backdrop = document.getElementById('drawerBackdrop');
  const titleEl = document.getElementById('drawerTitle');
  const subEl = document.getElementById('drawerSubtitle');
  const bodyEl = document.getElementById('drawerBody');
  if (!backdrop || !titleEl || !subEl || !bodyEl) return;

  titleEl.textContent = title;
  subEl.textContent = subtitle;
  bodyEl.innerHTML = bodyHtml;
  backdrop.hidden = false;
  document.body.style.overflow = 'hidden';

  if (typeof onMount === 'function') {
    onMount(bodyEl);
  }
}

export function closeDrawer() {
  const backdrop = document.getElementById('drawerBackdrop');
  const bodyEl = document.getElementById('drawerBody');
  if (!backdrop) return;
  backdrop.hidden = true;
  if (bodyEl) bodyEl.innerHTML = '';
  const modalBackdrop = document.getElementById('modalBackdrop');
  if (!modalBackdrop || modalBackdrop.hidden) {
    document.body.style.overflow = '';
  }
}

/**
 * Generates a readable unique ID with prefix.
 * @param {string} prefix
 * @returns {string}
 */
export function generateUID(prefix = 'ID') {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

/**
 * Optimal String Alignment / Damerau-Levenshtein edit distance (supports adjacent transpositions).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function damerauLevenshtein(a, b) {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

function isOrderedSubsequence(needle, haystack) {
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (needle[ni] === haystack[hi]) ni++;
  }
  return ni === needle.length;
}

function scoreSingleToken(token, words, fullTarget) {
  if (fullTarget.startsWith(token)) return 100;
  if (words.some((w) => w.startsWith(token))) return 92;
  if (fullTarget.includes(token)) return 82;

  const maxEdits = token.length <= 2 ? 0 : token.length <= 5 ? 1 : 2;
  if (maxEdits > 0) {
    let bestWordScore = 0;
    for (const word of words) {
      if (Math.abs(word.length - token.length) > maxEdits + 2) continue;
      // Compare against word and prefix slice of word to forgive typos while typing
      const distFull = damerauLevenshtein(token, word);
      const prefix = word.slice(0, token.length);
      const distPrefix = prefix.length >= 3 ? damerauLevenshtein(token, prefix) : 99;
      const dist = Math.min(distFull, distPrefix);
      if (dist <= maxEdits) {
        const s = Math.max(40, 74 - dist * 16 - Math.abs(word.length - token.length) * 2);
        if (s > bestWordScore) bestWordScore = s;
      }
    }
    if (bestWordScore > 0) return bestWordScore;
  }

  if (token.length >= 3 && isOrderedSubsequence(token, fullTarget)) {
    return 36;
  }

  return 0;
}

function scorePhoneDigits(qDigits, rawPhone) {
  const pDigits = String(rawPhone || '').replace(/\D/g, '');
  if (!qDigits || !pDigits) return 0;

  if (pDigits.includes(qDigits)) {
    return qDigits.length >= 6 ? 98 : 88;
  }

  if (qDigits.length < 4) return 0;
  const maxEdits = qDigits.length >= 8 ? 2 : 1;
  let bestDist = 99;

  if (pDigits.length <= qDigits.length) {
    bestDist = damerauLevenshtein(qDigits, pDigits);
  } else {
    for (let i = 0; i <= pDigits.length - qDigits.length; i++) {
      const slice = pDigits.slice(i, i + qDigits.length);
      const dist = damerauLevenshtein(qDigits, slice);
      if (dist < bestDist) bestDist = dist;
    }
  }

  if (bestDist <= maxEdits) {
    return Math.max(48, 80 - bestDist * 15);
  }
  return 0;
}

/**
 * Scores a patient record against a search query using exact + fuzzy matching
 * across full name, Patient ID, mobile digits, and treatment type.
 * @param {Record<string, any>} patient
 * @param {string} rawQuery
 * @returns {number}
 */
export function scoreFuzzyPatientMatch(patient, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return 0;

  const name = String(patient.fullName || '').toLowerCase();
  const id = String(patient.id || '').toLowerCase();
  const treatment = String(patient.treatmentType || '').toLowerCase();
  const dentist = String(patient.dentistName || '').toLowerCase();
  const combinedText = `${id} ${name} ${treatment} ${dentist}`;
  const words = combinedText.split(/[\s\-_/.,]+/).filter(Boolean);

  // Check digit-focused phone match whenever query contains digits
  const qDigits = q.replace(/\D/g, '');
  const phoneScore = qDigits.length >= 3 ? scorePhoneDigits(qDigits, patient.mobile) : 0;

  // Multi-token text match (every word in query must match reasonably if >1 word)
  const qTokens = q.split(/\s+/).filter(Boolean);
  let textScore = 0;
  if (qTokens.length === 1) {
    textScore = scoreSingleToken(qTokens[0], words, combinedText);
  } else if (qTokens.length > 1) {
    let total = 0;
    let allMatched = true;
    for (const tok of qTokens) {
      const tokDigits = tok.replace(/\D/g, '');
      const sText = scoreSingleToken(tok, words, combinedText);
      const sPhone = tokDigits.length >= 3 ? scorePhoneDigits(tokDigits, patient.mobile) : 0;
      const best = Math.max(sText, sPhone);
      if (best === 0) {
        allMatched = false;
        break;
      }
      total += best;
    }
    if (allMatched) {
      textScore = Math.round(total / qTokens.length);
    }
  }

  return Math.max(phoneScore, textScore);
}

/**
 * Returns top fuzzy-matched patients ranked by relevance score.
 * @param {Array<Record<string, any>>} patients
 * @param {string} rawQuery
 * @param {number} [limit=7]
 */
export function fuzzySearchPatients(patients, rawQuery, limit = 7) {
  const scored = [];
  for (const p of patients) {
    const score = scoreFuzzyPatientMatch(p, rawQuery);
    if (score > 0) {
      scored.push({ patient: p, score });
    }
  }
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return String(a.patient.fullName || '').localeCompare(String(b.patient.fullName || ''));
  });
  return scored.slice(0, limit);
}

