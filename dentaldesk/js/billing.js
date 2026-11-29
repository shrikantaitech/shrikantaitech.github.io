import { iconSvg } from './icons.js';
import {
  computeInvoiceTotals,
  deleteInvoice,
  getInvoices,
  getPatientById,
  getPatients,
  getSettings,
  getTreatmentsCatalogue,
  PAYMENT_METHODS,
  recordInvoicePayment,
  saveInvoice
} from './storage.js';
import {
  closeModal,
  downloadCSV,
  escapeHtml,
  formatCurrency,
  formatDate,
  openConfirmDialog,
  openModal,
  showToast,
  todayISO
} from './utils.js';
import { openPatientProfileDrawer } from './patients.js';

const billState = {
  statusFilter: 'All', // All | Paid | Partial | Pending
  search: ''
};

export function openInvoiceFormModal({ editingId = null, prefillPatientId = '' } = {}, onSaved = null) {
  const patients = getPatients();
  if (!patients.length) {
    showToast('Add a patient before creating an invoice.', 'warning');
    return;
  }

  const catalogue = getTreatmentsCatalogue();
  const existing = editingId ? getInvoices().find((i) => i.id === editingId) : null;
  const selPatient = existing?.patientId || prefillPatientId || patients[0].id;

  let items = existing?.items?.length
    ? structuredClone(existing.items)
    : [{ treatmentId: catalogue[0]?.id || '', description: catalogue[0]?.name || 'Dental cleaning', qty: 1, unitPrice: catalogue[0]?.defaultFee || 1200 }];

  openModal({
    title: existing ? `Edit Invoice · ${existing.invoiceNumber}` : 'Create Patient Invoice',
    wide: true,
    bodyHtml: `
      <form id="invoiceForm" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="invPatientSelect">Patient *</label>
          <select id="invPatientSelect" name="patientId" class="select" required>
            ${patients.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === selPatient ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)})</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="invDateInput">Invoice Date *</label>
          <input id="invDateInput" name="date" type="date" class="input" required value="${escapeHtml(existing?.date || todayISO())}" />
        </div>

        <div class="form-field form-field-full">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
            <label class="form-label" style="margin:0;">Treatment Line Items</label>
            <div style="display:flex; gap:8px; align-items:center;">
              <select id="invAddCatalogueSel" class="select" style="height:34px; font-size:13px;">
                <option value="">+ Quick add from catalogue...</option>
                ${catalogue.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml(formatCurrency(c.defaultFee))})</option>`).join('')}
              </select>
              <button type="button" class="btn btn-sm btn-secondary" id="invAddBlankRowBtn">+ Custom Row</button>
            </div>
          </div>
          <div id="invLineItemsBox"></div>
        </div>

        <div class="form-field">
          <label class="form-label" for="invDiscountInput">Discount</label>
          <input id="invDiscountInput" name="discount" type="number" min="0" class="input mono" value="${escapeHtml(existing?.discount ?? 0)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="invTaxInput">Tax Rate (%)</label>
          <input id="invTaxInput" name="taxRate" type="number" min="0" max="100" step="0.5" class="input mono" value="${escapeHtml(existing?.taxRate ?? 0)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="invPaidInput">Amount Paid Now</label>
          <input id="invPaidInput" name="paidAmount" type="number" min="0" class="input mono" value="${escapeHtml(existing?.paidAmount ?? 0)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="invMethodSelect">Payment Method</label>
          <select id="invMethodSelect" name="paymentMethod" class="select">
            ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}" ${(existing?.paymentMethod || 'UPI') === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field form-field-full" id="invTotalsSummary" style="padding:12px 16px; border-radius:var(--radius-md); background:var(--bg-canvas); border:1px solid var(--border-hairline);"></div>

        <div class="form-field form-field-full">
          <label class="form-label" for="invNotesInput">Invoice Notes</label>
          <input id="invNotesInput" name="notes" type="text" class="input" placeholder="Optional payment terms or receipt remarks..." value="${escapeHtml(existing?.notes || '')}" />
        </div>

        <div id="invFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="invCancelBtn">Cancel</button>
      <button type="submit" form="invoiceForm" class="btn btn-primary">${existing ? 'Update Invoice' : 'Save Invoice'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#invoiceForm');
      const itemsBox = bodyEl.querySelector('#invLineItemsBox');
      const summaryEl = bodyEl.querySelector('#invTotalsSummary');
      const discountEl = bodyEl.querySelector('#invDiscountInput');
      const taxEl = bodyEl.querySelector('#invTaxInput');
      const paidEl = bodyEl.querySelector('#invPaidInput');
      const catSel = bodyEl.querySelector('#invAddCatalogueSel');
      const errEl = bodyEl.querySelector('#invFormError');

      const renderSummary = () => {
        const calc = computeInvoiceTotals(items, discountEl.value, taxEl.value, paidEl.value);
        summaryEl.innerHTML = `
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; font-size:13px;">
            <div>Subtotal: <strong class="mono">${escapeHtml(formatCurrency(calc.subtotal))}</strong></div>
            <div>Discount: <strong class="mono">-${escapeHtml(formatCurrency(calc.discount))}</strong></div>
            <div>Tax: <strong class="mono">${escapeHtml(formatCurrency(calc.taxAmount))}</strong></div>
            <div>Total: <strong class="mono" style="font-size:15px; color:var(--primary);">${escapeHtml(formatCurrency(calc.total))}</strong></div>
            <div>Balance Due: <strong class="mono" style="color:${calc.balance > 0 ? 'var(--danger)' : 'var(--success-text)'};">${escapeHtml(formatCurrency(calc.balance))} (${escapeHtml(calc.paymentStatus)})</strong></div>
          </div>
        `;
      };

      const renderRows = () => {
        itemsBox.innerHTML = items
          .map(
            (item, idx) => `
          <div class="invoice-line-row" data-row-idx="${idx}">
            <input type="text" class="input" data-item-desc="${idx}" placeholder="Procedure / description" value="${escapeHtml(item.description)}" />
            <input type="number" class="input mono" min="1" data-item-qty="${idx}" value="${escapeHtml(item.qty)}" aria-label="Quantity" />
            <input type="number" class="input mono" min="0" data-item-price="${idx}" value="${escapeHtml(item.unitPrice)}" aria-label="Unit price" />
            <button type="button" class="icon-btn" data-item-rem="${idx}" title="Remove row" style="color:var(--danger);" ${items.length <= 1 ? 'disabled' : ''}>${iconSvg('trash', 15)}</button>
          </div>
        `
          )
          .join('');

        itemsBox.querySelectorAll('[data-item-desc]').forEach((inp) => {
          inp.addEventListener('input', () => {
            items[Number(inp.dataset.itemDesc)].description = inp.value;
          });
        });
        itemsBox.querySelectorAll('[data-item-qty]').forEach((inp) => {
          inp.addEventListener('input', () => {
            items[Number(inp.dataset.itemQty)].qty = Math.max(1, Number(inp.value) || 1);
            renderSummary();
          });
        });
        itemsBox.querySelectorAll('[data-item-price]').forEach((inp) => {
          inp.addEventListener('input', () => {
            items[Number(inp.dataset.itemPrice)].unitPrice = Math.max(0, Number(inp.value) || 0);
            renderSummary();
          });
        });
        itemsBox.querySelectorAll('[data-item-rem]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (items.length <= 1) return;
            items.splice(Number(btn.dataset.itemRem), 1);
            renderRows();
            renderSummary();
          });
        });
      };

      renderRows();
      renderSummary();

      discountEl.addEventListener('input', renderSummary);
      taxEl.addEventListener('input', renderSummary);
      paidEl.addEventListener('input', renderSummary);

      catSel.addEventListener('change', () => {
        const chosen = catalogue.find((c) => c.id === catSel.value);
        if (chosen) {
          items.push({ treatmentId: chosen.id, description: chosen.name, qty: 1, unitPrice: chosen.defaultFee });
          catSel.value = '';
          renderRows();
          renderSummary();
        }
      });

      bodyEl.querySelector('#invAddBlankRowBtn')?.addEventListener('click', () => {
        items.push({ treatmentId: '', description: '', qty: 1, unitPrice: 0 });
        renderRows();
      });

      footerEl.querySelector('#invCancelBtn')?.addEventListener('click', closeModal);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(form).entries());
        fd.items = items;
        const res = saveInvoice(fd, editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast(`Saved invoice ${res.invoice.invoiceNumber}.`, 'success');
        if (typeof onSaved === 'function') onSaved(res.invoice);
      });
    }
  });
}

function openRecordPaymentModal(invoice, onDone) {
  openModal({
    title: `Record Payment · ${invoice.invoiceNumber}`,
    bodyHtml: `
      <form id="payModalForm" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label">Remaining Balance</label>
          <div class="mono" style="font-size:18px; font-weight:700; color:var(--danger);">${escapeHtml(formatCurrency(invoice.balance))}</div>
        </div>
        <div class="form-field">
          <label class="form-label" for="payDateInput">Payment Date</label>
          <input id="payDateInput" name="date" type="date" class="input" value="${todayISO()}" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="payAmountInput">Amount Received *</label>
          <input id="payAmountInput" name="amount" type="number" min="1" max="${invoice.balance}" class="input mono" value="${invoice.balance}" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="payMethodSelect">Payment Method</label>
          <select id="payMethodSelect" name="method" class="select">
            ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}" ${invoice.paymentMethod === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
          </select>
        </div>
        <div id="payErr" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="payCancelBtn">Cancel</button>
      <button type="submit" form="payModalForm" class="btn btn-primary">Record Payment</button>
    `,
    onMount: (bodyEl, footerEl) => {
      footerEl.querySelector('#payCancelBtn')?.addEventListener('click', closeModal);
      bodyEl.querySelector('#payModalForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const res = recordInvoicePayment(invoice.id, fd);
        if (!res.ok) {
          const err = bodyEl.querySelector('#payErr');
          err.textContent = res.error;
          err.hidden = false;
          return;
        }
        closeModal();
        showToast(`Payment recorded on ${invoice.invoiceNumber}.`, 'success');
        onDone();
      });
    }
  });
}

export function openInvoicePrintModal(invoice) {
  const settings = getSettings();
  const patient = getPatientById(invoice.patientId);

  openModal({
    title: `Invoice Preview · ${invoice.invoiceNumber}`,
    wide: true,
    bodyHtml: `
      <div class="invoice-sheet">
        <div class="invoice-sheet-header">
          <div>
            <h3 style="font-size:21px;">${escapeHtml(settings.clinicName)}</h3>
            <div style="font-size:13px; color:var(--text-secondary); margin-top:4px;">${escapeHtml(settings.clinicAddress)}</div>
            <div style="font-size:13px; color:var(--text-secondary);">${escapeHtml(settings.clinicPhone)} · ${escapeHtml(settings.clinicEmail)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px; color:var(--text-muted); font-weight:700;">CLINIC INVOICE</div>
            <div class="mono" style="font-size:18px; font-weight:700;">${escapeHtml(invoice.invoiceNumber)}</div>
            <div class="mono" style="font-size:13px; color:var(--text-secondary);">Date: ${escapeHtml(formatDate(invoice.date))}</div>
          </div>
        </div>

        <div class="detail-kv-grid" style="margin-bottom:18px;">
          <div>
            <div class="detail-kv-label">Billed To</div>
            <div class="detail-kv-value">${escapeHtml(patient?.fullName || invoice.patientId)}</div>
            <div style="font-size:13px; color:var(--text-secondary);">${escapeHtml(patient?.mobile || '')}${patient?.address ? ` · ${escapeHtml(patient.address)}` : ''}</div>
          </div>
          <div style="text-align:right;">
            <div class="detail-kv-label">Payment Status</div>
            <div class="detail-kv-value">${escapeHtml(invoice.paymentStatus)} (${escapeHtml(invoice.paymentMethod)})</div>
          </div>
        </div>

        <table class="data-table" style="border:1px solid var(--border-hairline); margin-bottom:16px;">
          <thead>
            <tr>
              <th>Description</th>
              <th class="num">Qty</th>
              <th class="num">Unit Price</th>
              <th class="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(invoice.items || [])
              .map(
                (it) => `
              <tr>
                <td>${escapeHtml(it.description)}</td>
                <td class="num mono">${it.qty}</td>
                <td class="num mono">${escapeHtml(formatCurrency(it.unitPrice))}</td>
                <td class="num mono">${escapeHtml(formatCurrency(it.qty * it.unitPrice))}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>

        <div style="display:flex; justify-content:flex-end;">
          <div style="min-width:260px; display:flex; flex-direction:column; gap:6px; font-size:14px;">
            <div style="display:flex; justify-content:space-between;"><span>Subtotal</span><span class="mono">${escapeHtml(formatCurrency(invoice.subtotal))}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Discount</span><span class="mono">-${escapeHtml(formatCurrency(invoice.discount))}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Tax (${invoice.taxRate || 0}%)</span><span class="mono">${escapeHtml(formatCurrency(invoice.taxAmount))}</span></div>
            <div style="display:flex; justify-content:space-between; font-weight:700; font-size:16px; padding-top:6px; border-top:1px solid var(--border-hairline);"><span>Total</span><span class="mono">${escapeHtml(formatCurrency(invoice.total))}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Paid</span><span class="mono">${escapeHtml(formatCurrency(invoice.paidAmount))}</span></div>
            <div style="display:flex; justify-content:space-between; font-weight:700;"><span>Balance Due</span><span class="mono">${escapeHtml(formatCurrency(invoice.balance))}</span></div>
          </div>
        </div>

        ${invoice.notes ? `<div style="margin-top:16px; font-size:13px; color:var(--text-secondary);"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</div>` : ''}
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="invPrevCloseBtn">Close</button>
      <button type="button" class="btn btn-primary" id="invPrevPrintBtn">${iconSvg('printer', 15)}<span>Print / Save PDF</span></button>
    `,
    onMount: (_, footerEl) => {
      footerEl.querySelector('#invPrevCloseBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#invPrevPrintBtn')?.addEventListener('click', () => window.print());
    }
  });
}

export function exportBillingCSV() {
  const rows = getInvoices().map((inv) => {
    const p = getPatientById(inv.patientId);
    return {
      invoiceNumber: inv.invoiceNumber,
      date: inv.date,
      patientId: inv.patientId,
      patientName: p?.fullName || 'Unknown',
      itemsSummary: (inv.items || []).map((i) => `${i.description} x${i.qty}`).join('; '),
      subtotal: inv.subtotal,
      discount: inv.discount,
      taxAmount: inv.taxAmount,
      total: inv.total,
      paidAmount: inv.paidAmount,
      balance: inv.balance,
      paymentMethod: inv.paymentMethod,
      paymentStatus: inv.paymentStatus
    };
  });

  downloadCSV(
    `dentaldesk-billing-${todayISO()}.csv`,
    [
      { key: 'invoiceNumber', label: 'Invoice #' },
      { key: 'date', label: 'Date' },
      { key: 'patientId', label: 'Patient ID' },
      { key: 'patientName', label: 'Patient Name' },
      { key: 'itemsSummary', label: 'Line Items' },
      { key: 'subtotal', label: 'Subtotal' },
      { key: 'discount', label: 'Discount' },
      { key: 'taxAmount', label: 'Tax' },
      { key: 'total', label: 'Total' },
      { key: 'paidAmount', label: 'Paid' },
      { key: 'balance', label: 'Balance' },
      { key: 'paymentMethod', label: 'Payment Method' },
      { key: 'paymentStatus', label: 'Status' }
    ],
    rows
  );
  showToast(`Exported ${rows.length} invoices to CSV.`, 'success');
}

function renderPaymentStatusBadge(status) {
  if (status === 'Paid') return `<span class="status-label status-completed">${iconSvg('checkCircle', 12)}<span>Paid</span></span>`;
  if (status === 'Partial') return `<span class="status-label status-due-today">${iconSvg('clock', 12)}<span>Partial</span></span>`;
  return `<span class="status-label status-overdue">${iconSvg('alertCircle', 12)}<span>Pending</span></span>`;
}

/**
 * Renders the Billing, Invoices & Payments module.
 * @param {HTMLElement} container
 */
export function renderBillingView(container) {
  const all = getInvoices();
  const q = billState.search.trim().toLowerCase();

  const totalBilled = all.reduce((sum, i) => sum + (Number(i.total) || 0), 0);
  const totalCollected = all.reduce((sum, i) => sum + (Number(i.paidAmount) || 0), 0);
  const totalOutstanding = all.reduce((sum, i) => sum + (Number(i.balance) || 0), 0);

  const filtered = all.filter((inv) => {
    const p = getPatientById(inv.patientId);
    if (billState.statusFilter !== 'All' && inv.paymentStatus !== billState.statusFilter) return false;
    if (q) {
      const hay = `${inv.invoiceNumber} ${p?.fullName || ''} ${inv.paymentMethod} ${(inv.items || []).map((x) => x.description).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => b.date.localeCompare(a.date));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Billing, Invoices & Payments</h2>
        <p class="page-subheading">Manual clinic invoicing in INR (₹), balance tracking, printable receipts, and CSV ledger exports</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="billExportCsvBtn">${iconSvg('download', 16)}<span>Export Billing CSV</span></button>
        <button type="button" class="btn btn-primary" id="billNewInvBtn">${iconSvg('plus', 16)}<span>Create Invoice</span></button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Billed</span></div>
        <div class="kpi-value">${escapeHtml(formatCurrency(totalBilled))}</div>
        <div class="kpi-meta">${all.length} invoices generated</div>
      </div>
      <div class="kpi-card kpi-tone-accent">
        <div class="kpi-label"><span>Total Collections</span></div>
        <div class="kpi-value">${escapeHtml(formatCurrency(totalCollected))}</div>
        <div class="kpi-meta">Recorded payments received</div>
      </div>
      <div class="kpi-card kpi-tone-danger">
        <div class="kpi-label"><span>Outstanding Balance</span></div>
        <div class="kpi-value">${escapeHtml(formatCurrency(totalOutstanding))}</div>
        <div class="kpi-meta">${all.filter((i) => i.balance > 0).length} open invoices</div>
      </div>
      <div class="kpi-card kpi-tone-primary">
        <div class="kpi-label"><span>Settled Invoices</span></div>
        <div class="kpi-value">${all.filter((i) => i.paymentStatus === 'Paid').length}</div>
        <div class="kpi-meta">Marked Paid in full</div>
      </div>
    </div>

    <div class="toolbar">
      <div class="segmented-tabs">
        ${['All', 'Paid', 'Partial', 'Pending']
          .map(
            (st) => `
          <button type="button" class="seg-tab ${billState.statusFilter === st ? 'active' : ''}" data-bill-status="${st}">
            ${st === 'All' ? 'All Invoices' : st}
          </button>
        `
          )
          .join('')}
      </div>

      <div class="toolbar-group">
        <input type="search" id="billSearchInput" class="input" placeholder="Search invoice #, patient, treatment..." value="${escapeHtml(billState.search)}" />
      </div>
    </div>

    <div class="table-container">
      ${
        filtered.length
          ? `<div class="table-scroll">
              <table class="data-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Invoice # & Date</th>
                    <th>Patient</th>
                    <th>Items</th>
                    <th class="num">Total</th>
                    <th class="num">Paid / Balance</th>
                    <th>Status</th>
                    <th class="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((inv) => {
                      const p = getPatientById(inv.patientId);
                      return `
                        <tr>
                          <td data-label="Invoice">
                            <div class="mono" style="font-weight:700;">${escapeHtml(inv.invoiceNumber)}</div>
                            <div class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(formatDate(inv.date))}</div>
                          </td>
                          <td data-label="Patient">
                            <button type="button" class="btn-ghost" data-bill-profile="${escapeHtml(inv.patientId)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                              ${escapeHtml(p?.fullName || inv.patientId)}
                            </button>
                            <div class="meta-inline"><span class="mono">${escapeHtml(inv.patientId)}</span></div>
                          </td>
                          <td data-label="Items">
                            <div style="font-size:13px;">${escapeHtml((inv.items || []).map((it) => `${it.description} ×${it.qty}`).join(', '))}</div>
                            <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(inv.paymentMethod)}</div>
                          </td>
                          <td data-label="Total" class="num mono" style="font-weight:700;">${escapeHtml(formatCurrency(inv.total))}</td>
                          <td data-label="Balance" class="num">
                            <div class="mono" style="font-size:13px;">Paid: ${escapeHtml(formatCurrency(inv.paidAmount))}</div>
                            <div class="mono" style="font-size:12px; color:${inv.balance > 0 ? 'var(--danger)' : 'var(--text-muted)'};">Bal: ${escapeHtml(formatCurrency(inv.balance))}</div>
                          </td>
                          <td data-label="Status">${renderPaymentStatusBadge(inv.paymentStatus)}</td>
                          <td class="num" data-label="Actions">
                            <div class="table-row-actions">
                              ${
                                inv.balance > 0
                                  ? `<button type="button" class="btn btn-sm btn-accent" data-bill-pay="${escapeHtml(inv.id)}">Record Payment</button>`
                                  : ''
                              }
                              <button type="button" class="btn btn-sm btn-secondary" data-bill-print="${escapeHtml(inv.id)}">${iconSvg('printer', 14)}<span>Print / PDF</span></button>
                              <button type="button" class="icon-btn" title="Edit invoice" data-bill-edit="${escapeHtml(inv.id)}">${iconSvg('edit', 15)}</button>
                              <button type="button" class="icon-btn" title="Delete invoice" data-bill-del="${escapeHtml(inv.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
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
              <div class="empty-state-icon">${iconSvg('billing', 22)}</div>
              <div class="empty-state-title">No invoices found</div>
              <p class="empty-state-desc">Create an itemized clinic invoice in INR (₹) to track patient payments and balances.</p>
              <button type="button" class="btn btn-primary" id="billEmptyNewBtn">${iconSvg('plus', 15)}<span>Create Invoice</span></button>
            </div>`
      }
    </div>
  `;

  const rerender = () => renderBillingView(container);

  container.querySelector('#billNewInvBtn')?.addEventListener('click', () => openInvoiceFormModal({}, rerender));
  container.querySelector('#billEmptyNewBtn')?.addEventListener('click', () => openInvoiceFormModal({}, rerender));
  container.querySelector('#billExportCsvBtn')?.addEventListener('click', exportBillingCSV);

  container.querySelectorAll('[data-bill-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      billState.statusFilter = btn.dataset.billStatus;
      rerender();
    });
  });

  container.querySelector('#billSearchInput')?.addEventListener('input', (e) => {
    billState.search = e.target.value;
    rerender();
    const inp = container.querySelector('#billSearchInput');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  container.querySelectorAll('[data-bill-profile]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.billProfile, rerender));
  });

  container.querySelectorAll('[data-bill-pay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inv = getInvoices().find((i) => i.id === btn.dataset.billPay);
      if (inv) openRecordPaymentModal(inv, rerender);
    });
  });

  container.querySelectorAll('[data-bill-print]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inv = getInvoices().find((i) => i.id === btn.dataset.billPrint);
      if (inv) openInvoicePrintModal(inv);
    });
  });

  container.querySelectorAll('[data-bill-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openInvoiceFormModal({ editingId: btn.dataset.billEdit }, rerender));
  });

  container.querySelectorAll('[data-bill-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Invoice',
        message: 'Delete this invoice record permanently?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          deleteInvoice(btn.dataset.billDel);
          showToast('Invoice deleted.', 'info');
          rerender();
        }
      });
    });
  });
}
