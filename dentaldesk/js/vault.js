// Local-only vault, format 1. A password unlocks one grant, never the whole keyring.
// Only the owner can decrypt the recovery keys used to rotate staff access.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const rounds = 600000;
const scopes = new Map([
  ['owner', ['schedule', 'care', 'office']],
  ['dentist', ['schedule', 'care']],
  ['reception', ['schedule']]
]);

function encode(bytes) {
  const data = new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < data.length; i += 32768) out += String.fromCharCode(...data.subarray(i, i + 32768));
  return btoa(out);
}
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const random = size => encode(crypto.getRandomValues(new Uint8Array(size)));
const aes = raw => crypto.subtle.importKey('raw', decode(raw), 'AES-GCM', false, ['encrypt','decrypt']);

async function derive(password, salt) {
  const source = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: rounds, salt: decode(salt) },
    source, {name: 'AES-GCM', length: 256}, false, ['encrypt','decrypt']
  );
}

function params(label, iv) {
  return { name: 'AES-GCM', iv: decode(iv), additionalData: encoder.encode(JSON.stringify(label)), tagLength: 128 };
}
async function seal(key, label, value) {
  const iv = random(12);
  const data = await crypto.subtle.encrypt(params(label, iv), key, encoder.encode(JSON.stringify(value)));
  return { iv, data: encode(data) };
}
async function open(key, label, box) {
  const data = await crypto.subtle.decrypt(params(label, box.iv), key, decode(box.data));
  return JSON.parse(decoder.decode(data));
}

const accountLabel = (v, u) => ['account', v.id, u.name, u.role];
const grantLabel = (v, u) => ['grant', v.id, v.epoch, u.name, u.role];
const boxLabel = (v, scope) => ['data', v.id, v.epoch, scope];
const normalize = name => name.trim().toLowerCase();
const validName = name => /^[a-z0-9][a-z0-9._-]{2,39}$/.test(name);
const freshKeys = () => ({ schedule: random(32), care: random(32), office: random(32) });

async function wrapPassword(v, user, password, secret) {
  if (password.length < 14 || password.trim().length < 14 || password.length > 256)
    throw Error('Use a passphrase of 14–256 characters.');
  user.salt = random(16);
  user.lock = await seal(await derive(password, user.salt), accountLabel(v, user), secret);
}
async function grant(v, user, secret, keys) {
  const subset = Object.fromEntries(scopes.get(user.role).map(scope => [scope, keys[scope]]));
  user.grant = await seal(await aes(secret), grantLabel(v, user), subset);
}
async function add(v, rawName, role, password, keys) {
  const name = normalize(rawName);
  if (!validName(name)) throw Error('Use 3–40 letters, numbers, dots, hyphens or underscores.');
  if (v.users.some(u => u.name === name)) throw Error('That username is taken.');
  const user = { name, role };
  const secret = random(32);
  await wrapPassword(v, user, password, secret);
  await grant(v, user, secret, keys);
  v.users.push(user);
  return {name, role, secret};
}

// The reception compartment contains a strict projection. Never spread private fields into it.
function slot({id, patientId, dentistName, date, time, durationMins, status}) {
  return {id, patientId, dentistName, date, time, durationMins, status};
}
function schedule(state) {
  return {
    directory: state.patients.map(({id, fullName, mobile}) => ({id, fullName, mobile})),
    dentists: state.settings.dentists.map(d => d.name),
    visits: state.appointments.map(slot)
  };
}

function split(state, role, office) {
  if (role === 'reception') return {schedule: state};
  const { invoices, nextInvoiceSeq, appointments, ...rest } = state;
  const care = {...rest, visitDetails: appointments.map(({id, patientId, date, time, dentistName, durationMins, status, ...privateFields}) =>
    ({id, patientId, privateFields}))};
  const parts = {schedule: schedule(state), care};
  if (role === 'owner') parts.office = {...office, invoices, nextInvoiceSeq};
  return parts;
}
function join({schedule: desk, care, office}) {
  if (!care) return desk;
  const {visitDetails, ...clinic} = care;
  const details = new Map(visitDetails.map(d => [d.id, d]));
  const appointments = desk.visits.map(a => {
    const d = details.get(a.id);
    const personal = d?.patientId === a.patientId ? d.privateFields : {notes:'', treatmentType:'General visit'};
    return {...personal, ...slot(a)};
  });
  return {...clinic, appointments, invoices:office?.invoices ?? [], nextInvoiceSeq:office?.nextInvoiceSeq ?? 1001};
}

async function writeParts(v, keys, parts) {
  for (const [name, data] of Object.entries(parts)) {
    v.boxes[name] = await seal(await aes(keys[name]), boxLabel(v, name), data);
  }
}
export async function createVault(name, password, state, legacy = {}) {
  const v = {format:1, id:random(16), epoch:1, revision:1, users:[], boxes:{}};
  const keys = freshKeys();
  const owner = await add(v, name, 'owner', password, keys);
  await writeParts(v, keys, split(state, 'owner', {members:[owner], legacy}));
  return v;
}

export async function unlock(v, name, password) {
  if (v.format !== 1 || !Array.isArray(v.users) || v.users.length > 64) throw Error('Invalid vault.');
  const user = v.users.find(u => u.name === normalize(name));
  const wrapping = await derive(password, user?.salt || random(16));
  if (!user || !scopes.has(user.role)) throw Error('Invalid account.');
  const secret = await open(wrapping, accountLabel(v,user), user.lock);
  const keys = await open(await aes(secret), grantLabel(v,user), user.grant);
  const parts = {};
  for (const scope of scopes.get(user.role)) {
    parts[scope] = await open(await aes(keys[scope]), boxLabel(v,scope), v.boxes[scope]);
  }
  if (user.role === 'owner') {
    const members = parts.office.members;
    if (members.length !== v.users.length || members.some((m,i) =>
      m.name !== v.users[i].name || m.role !== v.users[i].role)) throw Error('Invalid roster.');
  }
  return {role:user.role, name:user.name, keys, state:join(parts), office:parts.office};
}

export async function saveVault(v, session, state) {
  const next = {...v, revision:v.revision + 1, boxes:{...v.boxes}};
  await writeParts(next, session.keys, split(state, session.role, session.office));
  return next;
}

// Reauthenticate and use only the identity and scope recovered from the encrypted grant.
export async function changeAccess(v, username, password, change) {
  const current = await unlock(v, username, password);
  const next = structuredClone(v);
  next.revision++;
  const self = next.users.find(u => u.name === current.name);
  if (change.type === 'password') {
    const key = await derive(password, self.salt);
    const secret = await open(key, accountLabel(v,self), self.lock);
    await wrapPassword(next, self, change.password, secret);
    return next;
  }
  if (current.role !== 'owner') throw Error('Only the owner can change staff access.');
  const members = current.office.members;
  if (change.type === 'add') {
    if (!['dentist','reception'].includes(change.role) || members.length >= 64) throw Error('Invalid role or team limit.');
    members.push(await add(next, change.name, change.role, change.password, current.keys));
  } else if (change.type === 'remove') {
    const index = members.findIndex(m => m.name === change.name && m.role !== 'owner');
    if (index < 0) throw Error('Choose an existing staff account.');
    next.users.splice(index, 1);
    members.splice(index, 1);
    next.epoch++;
    current.keys = freshKeys();
    for (const [i, member] of members.entries()) {
      await grant(next, next.users[i], member.secret, current.keys);
    }
  } else throw Error('Unknown access change.');
  await writeParts(next, current.keys, split(current.state, 'owner', current.office));
  return next;
}
