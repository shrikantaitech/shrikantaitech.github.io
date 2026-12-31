import {browserVisits} from './browser-visits.js';
import { phoneButton } from './phone-booking.js';
import { readVault, writeVault, setup, oldData } from './device.js';
import { buildDemoDataset } from './storage.js';
import { changeAccess, saveVault, unlock } from './vault.js';
import { escapeHtml as esc, todayISO } from './utils.js';
import { iconSvg } from './icons.js';
let disconnectPhone;

const $ = selector => document.querySelector(selector);
const gate = $('#access');
const dialog = $('#accountDialog');
const notice = $('#saveNotice');
const brand = `<div class="v-brand"><img src="./assets/icons/desk.svg" width="40" height="40" alt=""><div>DentalDesk<small>by ShrikantAI</small></div></div>`;
const roles = {owner:'Owner', dentist:'Dentist', reception:'Reception'};
const username = `<label>Username<input name="name" required autocomplete="username" maxlength="40" pattern="[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,39}" title="3–40 letters, digits, dots, underscores or hyphens" placeholder="e.g. clinic.owner" autocapitalize="none" spellcheck="false"></label>`;
const password = (label, fresh = false) => `<label>${label}<input type="password" required name="${fresh?'fresh':'password'}" autocomplete="${fresh?'new':'current'}-password" maxlength="256" ${fresh?'minlength="14" placeholder="At least 14 characters"':''}></label>`;
const confirmField = '<label>Confirm password<input name="repeat" type="password" required autocomplete="new-password" maxlength="256"></label>';
let packet, session, release, locking = false, failed = false;
let pending = 0, writes = Promise.resolve();

function showGate(mode, legacy = false, reason = '') {
  const creating = mode === 'create', restoring = mode === 'restore', login = mode === 'login';
  gate.innerHTML = `<div class="v-shell">
    <section class="v-story">${brand}
      <div><span class="v-tag">${iconSvg('lock',15)} Private clinic workspace</span>
        <h1>One clinic.<br><span>Access by role.</span></h1>
        <p>Reception manages appointments. Dentists can also open clinical charts. The clinic owner controls billing and staff access.</p></div>
      <img class="v-art" src="./assets/clinic.svg" alt="">
      <div class="v-caption"><span>Encrypted here · 5 min auto-lock</span><a href="/privacy.html#dentaldesk" target="_blank" rel="noopener">Privacy</a></div>
    </section>
    <section class="v-entry">
      <span class="v-label">${login?'Staff sign-in':restoring?'Local backup':'Owner setup'}</span>
      <h2>${login?'Unlock DentalDesk':restoring?'Restore your vault':'Create your clinic vault'}</h2>
      <p>${login?'Use your individual account for this browser profile.':restoring?'Use the owner credentials from the day the backup was saved. Staff access will also return to that date.':'Records stay in this browser. Save an encrypted backup. Lost owner passwords can’t be recovered.'}</p>
      ${reason ? `<p class="v-warning">${esc(reason)}</p>` : `<form id="vaultForm" method="post">
        ${creating && !legacy ? '<label>Clinic name<input name="clinic" required maxlength="90" placeholder="Your practice name"></label>':''}
        ${restoring?'<label>Encrypted backup<input type="file" name="file" accept=".json" required></label>':''}
        ${username}${password(creating?'Owner password':'Password',creating)}${creating?confirmField:''}
        ${creating && legacy?`<label class="v-warning"><input type="checkbox" required name="importOld"> Close older tabs first. I’m authorised to import unencrypted records, drafts and inbox settings and remove the originals after verification.</label>`:''}
        <p role="alert"></p>
        <button class="v-primary">${iconSvg('lock',16)} ${login?'Unlock workspace':restoring?'Restore & unlock':'Create encrypted vault'}</button>
      </form>
      ${!login && !legacy ? `<button class="v-link" id="switchMode">${restoring?'Back to owner setup':'Restore an encrypted backup'}</button>`:''}`}
      <div class="v-demo"><button id="tryDemo">Explore sample clinic →</button><small>Demo changes disappear when you leave</small></div>
    </section></div>`;
  $('#switchMode')?.addEventListener('click', () => showGate(restoring?'create':'restore'));
  $('#tryDemo').onclick = () => startWorkspace({role:'demo',state:buildDemoDataset()});
  $('#vaultForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const error = form.querySelector('[role=alert]');
    if (creating && fields.repeat !== fields.fresh) { error.textContent = 'Passwords do not match.'; return; }
    if (creating && fields.fresh.trim().length < 14) { error.textContent = 'Use at least 14 characters excluding outer spaces.'; return; }
    gate.inert = true;
    error.textContent = '';
    const submit = form.querySelector('button');
    const label = submit.innerHTML;
    submit.textContent = 'Opening…';
    try {
      const opened = await navigator.locks.request('dentaldesk-workspace', {ifAvailable:true}, async lock => {
        if (!lock) return false;
        if (login) {
          packet = await readVault();
          session = await unlock(packet, fields.name, fields.password);
        } else {
          ({packet, session} = await setup({...fields,password:fields.fresh || fields.password}));
        }
        form.reset();
        for (const key of Object.keys(fields)) delete fields[key];
        await startWorkspace(session);
        return new Promise(resolve => { release = resolve; });
      });
      if (opened === false) error.textContent = 'Lock DentalDesk in the other tab first.';
    } catch {
      if (session) { location.reload(); return; }
      error.textContent = login ? 'Could not unlock. Check the username and password or verify the vault is intact.'
        : restoring ? 'Check the backup file and matching owner credentials.' : 'Setup failed. Check earlier records, available storage and whether a vault already exists. Reload to retry.';
      form.querySelectorAll('input[type=password]').forEach(input => {input.value='';});
    } finally {
      gate.inert = false;
      submit.innerHTML = label;
    }
  });
}

function enqueue(operation) {
  pending++;
  notice.hidden = false;
  notice.textContent = 'Encrypting changes…';
  writes = writes.then(async () => {
    if (failed) return;
    const next = await operation();
    if (next) packet = await writeVault(next, packet);
  }).catch(() => {
    failed = true;
    notice.textContent = 'Changes could not be saved. Stop editing and check device storage. Reloading loses unsaved changes.';
    notice.classList.add('v-error');
    $('#app').inert = true;
    gate.inert = true;
    dialog.close();
  }).finally(() => {
    pending--;
    notice.hidden = !pending && !failed;
  });
  return writes;
}
function persist(state, options) {
  if (options?.clearArchive && session.role === 'owner') session.office.legacy = {};
  const snapshot = structuredClone(state);
  enqueue(() => saveVault(packet, session, snapshot));
}
async function lockNow() {
  if (locking) return;
  locking = true;
  disconnectPhone?.();
  dialog.close();
  document.body.replaceChildren('Locking DentalDesk…');
  await writes;
  release?.(true);
  location.reload();
}
function watchIdle() {
  const limit = 300000;
  let last = Date.now(), timer;
  function check(event) {
    if (Date.now() - last >= limit) return void lockNow();
    if (event?.isTrusted && event.type !== 'visibilitychange') last = Date.now();
    clearTimeout(timer);
    timer = setTimeout(check, limit - (Date.now() - last));
  }
  for (const type of ['pointerdown','keydown','input','wheel','visibilitychange']) document.addEventListener(type, check, true);
  check();
  window.addEventListener('beforeunload', e => {
    if (!locking && (pending || failed)) {e.preventDefault(); e.returnValue = true;}
  });
  window.addEventListener('pagehide', () => { document.body.replaceChildren(); });
  window.addEventListener('pageshow', e => {if (e.persisted) location.reload();});
}

async function startWorkspace(active) {
  const {role,state} = active;
  const demo = role === 'demo';
  document.body.dataset.role = role;
  gate.replaceChildren();
  gate.hidden = true;
  if (!demo) watchIdle();
  if (role === 'reception') {
    const {reception} = await import('./reception.js');
    gate.inert = false;
    gate.hidden = false;
    gate.innerHTML = `<div class="v-reception"><header>${brand}<div id="deskActions"></div></header><div id="schedule"></div></div>`;
    reception($('#schedule'),state,persist);
  } else {
    const {bootstrap} = await import('./app.js');
    $('#app').hidden = false;
    bootstrap(state,demo?null:persist,role);
    $('#sidebarStorageMeta').textContent = demo?'Sample data · temporary':'Encrypted on this device';
  }
  const actions = $('#deskActions') || $('#sessionActions');
  actions.innerHTML = `${demo?'':`<button id="accountButton" title="Account & access">${roles[role]}</button>`}
    <button id="lockButton">${iconSvg('lock',15)} ${demo?'Exit demo':'Lock'}</button>`;
  $('#lockButton').onclick = lockNow;
  if (!demo) $('#accountButton').onclick = account;
  if (demo) {
    const calendar=document.createElement('button');
    calendar.textContent='Voice calendar · demo';
    calendar.onclick=()=>window.open('../voice-agent-demo/#schedule','_blank','noopener,noreferrer');
    actions.prepend(calendar);
  }
  if (role === "owner") {
    const flush=async()=>{await writes;return !failed;};
    const enabled=()=>!locking && !failed;
    const phone=phoneButton(actions,flush,enabled), browser=browserVisits(actions,flush,enabled);
    disconnectPhone=()=>{phone?.();browser?.();};
  }
}

function account() {
  const owner = session.role === 'owner';
  const staff = packet.users.filter(u => u.role !== 'owner');
  dialog.innerHTML = `<button class="v-close" aria-label="Close">×</button>
    <span class="v-label">${roles[session.role]} · ${esc(session.name)}</span>
    <h2>Account &amp; access</h2>
    <p>Access changes lock this workspace. Sign in again to continue.</p>
    ${owner ? `<details open><summary>Clinic team (${staff.length})</summary>
      <p>Dentists have clinical charts, treatment fees and scheduling. Reception has patient names, phone numbers and scheduling. Only the owner has invoices and backups.</p>
      ${staff.map(u=>`<div class="v-member"><b>${esc(u.name)}</b> ${roles[u.role]}</div>`).join('')}
      <form data-action="add" method="post">
        ${username}<label>Staff role<select name="role"><option value="reception">Reception</option><option value="dentist">Dentist</option></select></label>
        ${password('New staff password',true)}${confirmField}${password('Your owner password')}
        <button class="v-primary">Add staff member</button>
      </form></details>
      ${staff.length?`<details><summary>Remove staff access</summary><p>This rotates the vault keys. Earlier backups and exports remain readable with their original credentials.</p>
      <form data-action="remove" method="post"><label>Staff member<select name="name">${staff.map(u=>`<option>${esc(u.name)}</option>`).join('')}</select></label>
      ${password('Your owner password')}<button class="v-primary">Remove access &amp; lock</button></form></details>`:''}
      <details><summary>Encrypted backup</summary><p>Save this file privately. Usernames and roles are visible. Restore on a fresh browser profile with the matching owner password. The backup includes access as of today.</p>
      <form data-action="backup" method="post">${password('Your owner password')}<button class="v-primary">Download encrypted backup</button></form></details>`:''}
    <details ${owner?'':'open'}><summary>Change my password</summary>
    <form data-action="password" method="post">${password('Current password')}${password('New password',true)}${confirmField}
    <button class="v-primary">Change password &amp; lock</button></form></details><p role="alert"></p>`;
  dialog.querySelector('.v-close').onclick = () => dialog.close();
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onsubmit = async e => {
    e.preventDefault();
    const form = e.target;
    const type = form.dataset.action;
    const {name,role,password:current,fresh,repeat} = Object.fromEntries(new FormData(form));
    const error = dialog.querySelector('[role=alert]');
    if (fresh !== repeat) { error.textContent = 'Passwords do not match.'; return; }
    if (fresh && (fresh.trim().length < 14 || fresh === current)) { error.textContent = 'Use a distinct password of at least 14 characters.'; return; }
    error.textContent = '';
    dialog.inert = true;
    await enqueue(async () => {
      try {
        if (type === 'backup') {
          const verified = await unlock(packet, session.name, current);
          if (verified.role !== 'owner' || locking) return;
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([JSON.stringify(packet)],{type:'application/json'}));
          a.download = `dentaldesk-${todayISO()}.vault.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href),10000);
          return;
        }
        return await changeAccess(packet, session.name, current, {type,name,role,password:fresh});
      } catch {
        error.textContent = 'Check your current password, unique username and access permissions.';
      }
    });
    dialog.inert = false;
    form.reset();
    if (!failed && !error.textContent) {
      if (type === 'backup') dialog.close();
      else lockNow();
    }
  };
  dialog.onclose = () => dialog.replaceChildren();
  dialog.showModal();
}

async function init() {
  if (self !== top) { gate.textContent = 'Open DentalDesk in its own tab.'; return; }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  try {
    if (!crypto.subtle || !navigator.locks || !indexedDB) throw Error();
    const exists = await readVault();
    const legacy = Object.keys(oldData()).length > 0;
    showGate(exists?'login':'create',legacy);
    if (exists && legacy) {
      const warning = document.createElement('p');
      warning.className = 'v-warning';
      warning.textContent = 'Earlier unencrypted records remain in this browser outside the vault. Close old tabs and secure those copies separately.';
      $('#vaultForm').before(warning);
    }
  } catch {
    showGate('create', false, 'Vault unavailable. Use a current browser with secure storage enabled over HTTPS.');
  }
}
init();
