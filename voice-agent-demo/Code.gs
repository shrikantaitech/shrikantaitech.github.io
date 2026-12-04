/**
 * ShrikantAI voice receptionist: lead receiver
 * Free "server" for the GitHub Pages demo.
 *
 * What it does for every finished call:
 *  1. Adds a row to the "Leads" sheet (with a click-to-chat WhatsApp link for staff)
 *  2. Emails the clinic
 *  3. Optionally sends the patient a WhatsApp confirmation (Meta WhatsApp Cloud API)
 *
 * Setup: see the steps in the chat reply. Secrets go in Project Settings > Script properties,
 * never in this file and never in index.html.
 *
 * Script properties (all optional except CLINIC_EMAIL):
 *   CLINIC_EMAIL   where new leads are emailed
 *   WA_TOKEN       WhatsApp Cloud API permanent access token
 *   WA_PHONE_ID    WhatsApp Cloud API phone number ID
 *   WA_TEMPLATE    approved template name (body uses 3 variables: name, slot, clinic)
 *   WA_LANG        template language code, for example en or en_US (default en)
 *   WA_API_VERSION Graph API version, check Meta docs for the current one (default v21.0)
 */

var SHEET_NAME = 'Leads';

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var d = JSON.parse(e.postData.contents);
    d = clean_(d);
    if (!d) return out_('invalid');

    var props = PropertiesService.getScriptProperties();
    var sh = getSheet_();
    var link = d.mobile
      ? 'https://wa.me/' + d.mobile + '?text=' + encodeURIComponent(
          'Hello ' + d.name + ', this is ' + d.clinic + '. We received your request for ' + d.slot + '. We will confirm shortly.')
      : '';
    sh.appendRow([new Date(), d.clinic, d.name, d.mobile, d.reason, d.slot, d.urgent ? 'URGENT' : '', d.lang, link]);

    emailClinic_(d, link, props);
    if (d.mobile && !d.urgent) { whatsappPatient_(d, props); }
    return out_('ok');
  } catch (err) {
    return out_('error');
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function doGet() { return out_('ready'); }

function clean_(d) {
  var cut = function (v, n) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').slice(0, n); };
  var mobile = String(d.mobile || '').replace(/\D/g, '');
  if (mobile && !/^91[6-9]\d{9}$/.test(mobile)) return null;       // reject junk numbers
  var out = {
    clinic: cut(d.clinic, 80), name: cut(d.name, 60), mobile: mobile,
    reason: cut(d.reason, 160), slot: cut(d.slot, 60), lang: cut(d.lang, 20),
    urgent: d.urgent === true
  };
  if (!out.clinic || (!out.reason && !out.name)) return null;
  return out;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Time', 'Clinic', 'Name', 'Mobile', 'Reason', 'Slot', 'Urgent', 'Language', 'Reply on WhatsApp']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function emailClinic_(d, link, props) {
  var to = props.getProperty('CLINIC_EMAIL');
  if (!to) return;
  var subject = (d.urgent ? 'URGENT: ' : '') + 'New patient request: ' + (d.name || 'unknown') + ' (' + d.slot + ')';
  var body = [
    'A patient just finished a call with Aditi.', '',
    'Name: ' + d.name, 'Mobile: ' + (d.mobile ? '+' + d.mobile : 'not given'),
    'Reason: ' + d.reason, 'Preferred slot: ' + d.slot, 'Language: ' + d.lang,
    d.urgent ? '\nURGENT: severe symptoms were mentioned. Please call back immediately.' : '',
    link ? '\nReply on WhatsApp: ' + link : ''
  ].join('\n');
  MailApp.sendEmail(to, subject, body);
}

function whatsappPatient_(d, props) {
  var token = props.getProperty('WA_TOKEN'), phoneId = props.getProperty('WA_PHONE_ID'), tpl = props.getProperty('WA_TEMPLATE');
  if (!token || !phoneId || !tpl) return;                        // not configured: skip silently
  var version = props.getProperty('WA_API_VERSION') || 'v21.0';
  UrlFetchApp.fetch('https://graph.facebook.com/' + version + '/' + phoneId + '/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      messaging_product: 'whatsapp',
      to: d.mobile,
      type: 'template',
      template: {
        name: tpl,
        language: { code: props.getProperty('WA_LANG') || 'en' },
        components: [{ type: 'body', parameters: [
          { type: 'text', text: d.name || 'there' },
          { type: 'text', text: d.slot },
          { type: 'text', text: d.clinic }
        ] }]
      }
    })
  });
}

function out_(msg) {
  return ContentService.createTextOutput(msg).setMimeType(ContentService.MimeType.TEXT);
} 
