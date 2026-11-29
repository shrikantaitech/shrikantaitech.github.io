import QRCode from './vendor/qrcode.esm.js';
import jsQR from './vendor/jsqr.esm.js';
import { iconSvg } from './icons.js';
import { getPatientById, getPatients, getSettings } from './storage.js';
import { closeModal, escapeHtml, formatDate, openModal, showToast } from './utils.js';

const QR_PREFIX = 'DENTALDESK:PAT:';

/**
 * Builds the canonical compact QR payload string for a patient record.
 * @param {{ id?: string } | string | null} patientOrId
 * @returns {string}
 */
export function buildPatientQrPayload(patientOrId) {
  const rawId = typeof patientOrId === 'string' ? patientOrId : patientOrId?.id;
  const id = String(rawId || '').trim();
  return id ? `${QR_PREFIX}${id}` : '';
}

/**
 * Extracts a normalized Patient ID from scanned QR text or manual lookup input.
 * Supports canonical `DENTALDESK:PAT:<ID>`, JSON payloads, URL params, and raw IDs.
 * @param {string} rawText
 * @returns {string | null}
 */
export function parsePatientQrPayload(rawText) {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (upper.startsWith(QR_PREFIX)) {
    const id = trimmed.slice(QR_PREFIX.length).trim();
    return id || null;
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        const candidate = parsed.patientId ?? parsed.patId ?? parsed.patient_id ?? parsed.id;
        if (candidate && String(candidate).trim()) {
          return String(candidate).trim();
        }
      }
    } catch {
      // Fall through to URL/raw matching
    }
  }

  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('patient=') || trimmed.includes('patientId=')) {
    try {
      const url = new URL(trimmed, 'https://dentaldesk.local');
      const paramId = url.searchParams.get('patient') || url.searchParams.get('patientId') || url.searchParams.get('id');
      if (paramId && paramId.trim()) return paramId.trim();
      if (url.hash) {
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
        const hashId = hashParams.get('patient') || hashParams.get('patientId') || hashParams.get('id');
        if (hashId && hashId.trim()) return hashId.trim();
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  // Reject multi-word arbitrary prose; allow ID-like tokens (e.g. PAT-1001)
  if (!/\s/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Resolves a Patient record from scanned QR text or ID string.
 * @param {string} rawText
 * @returns {{ patient: any | null, extractedId: string | null }}
 */
export function findPatientByQrText(rawText) {
  const extractedId = parsePatientQrPayload(rawText);
  if (!extractedId) return { patient: null, extractedId: null };

  const exact = getPatientById(extractedId);
  if (exact) return { patient: exact, extractedId };

  const targetUpper = extractedId.toUpperCase();
  const caseMatch = getPatients().find((p) => String(p.id).trim().toUpperCase() === targetUpper) || null;
  return { patient: caseMatch, extractedId };
}

/**
 * Renders a patient's unique QR code onto a <canvas> element.
 * @param {HTMLCanvasElement | null} canvas
 * @param {{ id: string }} patient
 * @param {{ width?: number }} [options]
 */
export async function renderPatientQrToCanvas(canvas, patient, options = {}) {
  if (!canvas || !patient?.id) return;
  const payload = buildPatientQrPayload(patient);
  await QRCode.toCanvas(canvas, payload, {
    width: options.width || 156,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF'
    }
  });
}

/**
 * Generates a PNG data URL for a patient's unique QR code.
 * @param {{ id: string }} patient
 * @param {{ width?: number }} [options]
 * @returns {Promise<string>}
 */
export async function generatePatientQrDataUrl(patient, options = {}) {
  const payload = buildPatientQrPayload(patient);
  if (!payload) return '';
  return QRCode.toDataURL(payload, {
    width: options.width || 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF'
    }
  });
}

/**
 * Downloads the patient's QR code as a PNG image.
 * @param {{ id: string, fullName?: string }} patient
 */
export async function downloadPatientQrPng(patient) {
  if (!patient?.id) return;
  try {
    const dataUrl = await generatePatientQrDataUrl(patient, { width: 420 });
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${String(patient.id).toLowerCase()}-qr-pass.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Downloaded QR pass for ${patient.fullName || patient.id}.`, 'success');
  } catch {
    showToast('Could not generate QR PNG download.', 'error');
  }
}

/**
 * Opens a printable Patient QR Pass modal for front-desk check-in / patient cards.
 * @param {any} patient
 */
export async function openPatientQrPassModal(patient) {
  if (!patient?.id) return;
  const settings = getSettings();
  const payload = buildPatientQrPayload(patient);
  let qrDataUrl = '';
  try {
    qrDataUrl = await generatePatientQrDataUrl(patient, { width: 320 });
  } catch {
    showToast('Unable to generate QR code for this patient.', 'error');
    return;
  }

  openModal({
    title: `Patient QR Pass — ${patient.id}`,
    bodyHtml: `
      <div class="invoice-sheet qr-pass-sheet">
        <div class="qr-pass-header">
          <div>
            <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.08em; color:#2563EB; font-weight:700;">
              ${escapeHtml(settings.clinicName || 'ShrikantAI Dental Clinic')}
            </div>
            <h3 style="margin:4px 0 2px; font-size:20px; color:#0F172A;">${escapeHtml(patient.fullName)}</h3>
            <div class="mono" style="font-size:13px; color:#475569; font-weight:600;">ID: ${escapeHtml(patient.id)}</div>
          </div>
          <span class="qr-pass-badge">Patient Check-in Pass</span>
        </div>

        <div class="qr-pass-body">
          <div class="qr-pass-frame">
            <img src="${qrDataUrl}" alt="QR Code for ${escapeHtml(patient.fullName)}" class="qr-pass-img" />
          </div>
          <div class="qr-pass-details">
            <div class="qr-pass-row">
              <span class="qr-pass-label">Mobile</span>
              <span class="mono qr-pass-val">${escapeHtml(patient.mobile || '—')}</span>
            </div>
            <div class="qr-pass-row">
              <span class="qr-pass-label">Assigned Dentist</span>
              <span class="qr-pass-val">${escapeHtml(patient.dentistName || '—')}</span>
            </div>
            <div class="qr-pass-row">
              <span class="qr-pass-label">Primary Treatment</span>
              <span class="qr-pass-val">${escapeHtml(patient.treatmentType || '—')}</span>
            </div>
            <div class="qr-pass-row">
              <span class="qr-pass-label">Next Recall</span>
              <span class="mono qr-pass-val">${escapeHtml(formatDate(patient.nextRecallDate))}</span>
            </div>
            <div class="qr-pass-payload mono">${escapeHtml(payload)}</div>
          </div>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="qrPassCloseBtn">Close</button>
      <button type="button" class="btn btn-secondary" id="qrPassDownloadBtn">${iconSvg('download', 15)}<span>Download PNG</span></button>
      <button type="button" class="btn btn-primary" id="qrPassPrintBtn">${iconSvg('printer', 15)}<span>Print Pass</span></button>
    `,
    onMount: (_, footerEl) => {
      footerEl.querySelector('#qrPassCloseBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#qrPassDownloadBtn')?.addEventListener('click', () => downloadPatientQrPng(patient));
      footerEl.querySelector('#qrPassPrintBtn')?.addEventListener('click', () => window.print());
    }
  });
}

/**
 * Decodes a QR code from an uploaded image file via an offscreen canvas.
 * @param {File} file
 * @returns {Promise<string | null>}
 */
export function decodeQrFromImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const code = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
        URL.revokeObjectURL(url);
        resolve(code ? code.data : null);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load the selected image file.'));
    };
    img.src = url;
  });
}

/**
 * Opens the browser camera QR Scanner modal with image-upload & manual ID fallbacks.
 * @param {{ onPatientFound: (patient: any) => void }} opts
 */
export function openPatientQrScannerModal({ onPatientFound }) {
  let activeStream = null;
  let rafId = 0;
  let isClosed = false;
  let lastScanTick = 0;
  let lastInvalidCode = '';
  let lastInvalidAt = 0;

  const offscreenCanvas = document.createElement('canvas');
  const offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });

  const stopCamera = (videoEl = null) => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      activeStream = null;
    }
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.srcObject = null;
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  openModal({
    title: 'Scan Patient QR Code',
    bodyHtml: `
      <div class="qr-scanner-wrap">
        <div class="qr-scanner-stage" id="qrScannerStage">
          <video id="qrScannerVideo" playsinline autoplay muted></video>
          <div class="qr-reticle" aria-hidden="true">
            <span class="qr-reticle-corner tl"></span>
            <span class="qr-reticle-corner tr"></span>
            <span class="qr-reticle-corner bl"></span>
            <span class="qr-reticle-corner br"></span>
          </div>
          <div class="qr-scanner-status" id="qrScannerStatus">Requesting camera access...</div>
        </div>

        <div id="qrScannerFeedback" class="qr-scanner-feedback" hidden></div>

        <div class="qr-scanner-controls">
          <select id="qrCameraSelect" class="select" aria-label="Select camera" hidden></select>
          <button type="button" class="btn btn-sm btn-secondary" id="qrRetryCameraBtn">
            ${iconSvg('camera', 15)}<span>Restart Camera</span>
          </button>
          <label class="btn btn-sm btn-secondary" for="qrImageFileInput" style="cursor:pointer;">
            ${iconSvg('upload', 15)}<span>Scan QR Image</span>
          </label>
          <input type="file" id="qrImageFileInput" accept="image/*" hidden />
        </div>

        <form id="qrManualLookupForm" class="qr-manual-form">
          <label class="form-label" for="qrManualInput" style="margin-bottom:4px;">Manual Patient ID / QR Lookup</label>
          <div style="display:flex; gap:8px;">
            <input
              type="text"
              id="qrManualInput"
              class="input mono"
              style="flex:1;"
              placeholder="e.g. PAT-1001 or DENTALDESK:PAT:PAT-1001"
              autocomplete="off"
            />
            <button type="submit" class="btn btn-primary">Find Record</button>
          </div>
        </form>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="qrScannerCloseBtn">Close</button>
    `,
    onBeforeClose: (bodyEl) => {
      isClosed = true;
      stopCamera(/** @type {HTMLVideoElement | null} */ (bodyEl.querySelector('#qrScannerVideo')));
    },
    onMount: (bodyEl, footerEl) => {
      const videoEl = /** @type {HTMLVideoElement | null} */ (bodyEl.querySelector('#qrScannerVideo'));
      const stageEl = bodyEl.querySelector('#qrScannerStage');
      const statusEl = bodyEl.querySelector('#qrScannerStatus');
      const feedbackEl = bodyEl.querySelector('#qrScannerFeedback');
      const cameraSelect = /** @type {HTMLSelectElement | null} */ (bodyEl.querySelector('#qrCameraSelect'));
      const retryBtn = bodyEl.querySelector('#qrRetryCameraBtn');
      const imageInput = /** @type {HTMLInputElement | null} */ (bodyEl.querySelector('#qrImageFileInput'));
      const manualForm = bodyEl.querySelector('#qrManualLookupForm');
      const manualInput = /** @type {HTMLInputElement | null} */ (bodyEl.querySelector('#qrManualInput'));

      const setFeedback = (message, tone = 'info') => {
        if (!feedbackEl) return;
        if (!message) {
          feedbackEl.setAttribute('hidden', '');
          feedbackEl.textContent = '';
          feedbackEl.className = 'qr-scanner-feedback';
          return;
        }
        feedbackEl.removeAttribute('hidden');
        feedbackEl.className = `qr-scanner-feedback is-${tone}`;
        feedbackEl.textContent = message;
      };

      const setStatus = (text) => {
        if (statusEl) statusEl.textContent = text;
      };

      const handleDecodedText = (rawText, source = 'camera') => {
        const { patient, extractedId } = findPatientByQrText(rawText);
        if (patient) {
          isClosed = true;
          stopCamera(videoEl);
          closeModal();
          showToast(`Opened patient profile: ${patient.fullName} (${patient.id})`, 'success');
          if (typeof onPatientFound === 'function') {
            onPatientFound(patient);
          }
          return true;
        }

        const now = Date.now();
        if (source === 'camera' && rawText === lastInvalidCode && now - lastInvalidAt < 1800) {
          return false;
        }
        lastInvalidCode = rawText;
        lastInvalidAt = now;

        const hint = extractedId
          ? `No patient matched ID "${extractedId}". Check that this QR pass belongs to an active record in this clinic.`
          : 'QR code recognized, but it is not a valid DentalDesk Patient Pass.';
        setFeedback(hint, 'warning');
        return false;
      };

      const scanLoop = (ts) => {
        if (isClosed || !videoEl || !activeStream) return;
        if (
          videoEl.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
          videoEl.videoWidth > 0 &&
          videoEl.videoHeight > 0 &&
          offscreenCtx &&
          ts - lastScanTick >= 120
        ) {
          lastScanTick = ts;
          const w = videoEl.videoWidth;
          const h = videoEl.videoHeight;
          if (offscreenCanvas.width !== w) offscreenCanvas.width = w;
          if (offscreenCanvas.height !== h) offscreenCanvas.height = h;
          offscreenCtx.drawImage(videoEl, 0, 0, w, h);
          const frame = offscreenCtx.getImageData(0, 0, w, h);
          const code = jsQR(frame.data, w, h, { inversionAttempts: 'dontInvert' });
          if (code && code.data) {
            if (handleDecodedText(code.data, 'camera')) return;
          }
        }
        rafId = requestAnimationFrame(scanLoop);
      };

      const populateCameraList = async (selectedId = '') => {
        if (!cameraSelect || !navigator.mediaDevices?.enumerateDevices) return;
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          if (videoInputs.length > 1) {
            cameraSelect.innerHTML = videoInputs
              .map(
                (dev, i) =>
                  `<option value="${escapeHtml(dev.deviceId)}" ${dev.deviceId === selectedId ? 'selected' : ''}>${escapeHtml(
                    dev.label || `Camera ${i + 1}`
                  )}</option>`
              )
              .join('');
            cameraSelect.hidden = false;
          } else {
            cameraSelect.hidden = true;
          }
        } catch {
          cameraSelect.hidden = true;
        }
      };

      const startCamera = async (deviceId = '') => {
        if (isClosed || !videoEl) return;
        stopCamera(videoEl);
        setFeedback('');
        stageEl?.classList.remove('is-unavailable');

        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          stageEl?.classList.add('is-unavailable');
          setStatus('Camera API unavailable in this browser.');
          setFeedback('Live camera access is unavailable here. Upload a QR image or enter a Patient ID below.', 'warning');
          return;
        }

        setStatus('Starting camera...');
        try {
          const videoConstraints = deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

          const stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false
          });

          if (isClosed) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          activeStream = stream;
          videoEl.srcObject = stream;
          await videoEl.play();
          setStatus('Point camera at a patient QR pass');

          const activeTrack = stream.getVideoTracks()[0];
          const currentDeviceId = activeTrack?.getSettings?.().deviceId || deviceId;
          await populateCameraList(currentDeviceId);

          rafId = requestAnimationFrame(scanLoop);
        } catch (err) {
          stageEl?.classList.add('is-unavailable');
          const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
          let msg = 'Could not access the camera. You can upload a QR image or enter the Patient ID below.';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            msg = 'Camera permission was denied. Allow camera access in browser settings, or upload a QR image below.';
          } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
            msg = 'No camera device was detected. Upload a QR image or enter the Patient ID below.';
          }
          setStatus('Camera inactive');
          setFeedback(msg, 'error');
        }
      };

      footerEl.querySelector('#qrScannerCloseBtn')?.addEventListener('click', closeModal);
      retryBtn?.addEventListener('click', () => startCamera(cameraSelect?.value || ''));
      cameraSelect?.addEventListener('change', (e) => {
        const target = /** @type {HTMLSelectElement} */ (e.target);
        startCamera(target.value);
      });

      imageInput?.addEventListener('change', async (e) => {
        const target = /** @type {HTMLInputElement} */ (e.target);
        const file = target.files?.[0];
        if (!file) return;
        try {
          setFeedback('');
          const decoded = await decodeQrFromImageFile(file);
          if (!decoded) {
            setFeedback('No QR code was found in that image. Try a clearer crop of the QR pass.', 'warning');
          } else {
            handleDecodedText(decoded, 'image');
          }
        } catch {
          setFeedback('Could not read the selected image file.', 'error');
        } finally {
          target.value = '';
        }
      });

      manualForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = manualInput?.value.trim() || '';
        if (!raw) {
          setFeedback('Enter a Patient ID or QR payload to look up.', 'warning');
          return;
        }
        handleDecodedText(raw, 'manual');
      });

      startCamera();
    }
  });
}
