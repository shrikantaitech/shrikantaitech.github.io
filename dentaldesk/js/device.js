import { createVault, unlock } from './vault.js';
import { buildEmptyDataset, migrateLegacyOrParsed } from './storage.js';

const legacyKeys = ['shrikantai_dentaldesk_v2', 'shrikantai_recall_radar_v1',
  'shrikantai_recall_radar_patient_draft_v1', 'sai_dd_aditi_v1'];

export function oldData() {
  return Object.fromEntries(legacyKeys.map(key => [key, localStorage.getItem(key)]).filter(([,v]) => v !== null));
}

// Compare revisions inside the same transaction as the write, including initial creation.
function transaction(next, expected) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('dentaldesk-vault', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('vault');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('vault', next ? 'readwrite' : 'readonly');
      const store = tx.objectStore('vault');
      const read = store.get('active');
      read.onsuccess = () => {
        if (!next) return;
        const v = read.result;
        if (v?.id !== expected?.id || v?.revision !== expected?.revision || !!v !== !!expected) {
          tx.abort();
          return;
        }
        store.put(next, 'active');
      };
      tx.oncomplete = () => resolve(next || read.result);
      tx.onabort = () => reject(tx.error || Error('Vault changed. Reload before continuing.'));
      db.close();
    };
  });
}
export const readVault = () => transaction();
export const writeVault = (next, expected) => transaction(next, expected);

export async function setup({name, password, clinic, importOld, file}) {
  const legacy = oldData();
  if (Object.keys(legacy).length && (!importOld || file)) throw Error('Earlier browser records found.');
  let packet;
  if (file) {
    packet = JSON.parse(await file.text());
    const check = await unlock(packet, name, password);
    if (check.role !== 'owner') throw Error('Owner required.');
  } else {
    const active = legacy[legacyKeys[0]] ?? legacy[legacyKeys[1]];
    let state = buildEmptyDataset();
    Object.assign(state.settings, {clinicName:clinic?.trim() || 'My clinic', clinicPhone:'', clinicAddress:'',
      clinicEmail:'', dentists:[{id:'doc-1',name:'Duty dentist',specialty:'',phone:''}]});
    if (active !== undefined) {
      const data = JSON.parse(active);
      if (!Array.isArray(data?.patients)) throw Error('Unreadable previous records.');
      state = migrateLegacyOrParsed(data);
    }
    // Keep the originals, including any previous draft and integration settings, owner-only.
    packet = await createVault(name, password, state, legacy);
  }
  await writeVault(packet, null);
  const saved = await readVault();
  const session = await unlock(saved, name, password);
  for (const [key, raw] of Object.entries(legacy)) {
    if (session.office.legacy[key] === raw && localStorage.getItem(key) === raw) localStorage.removeItem(key);
  }
  return {packet:saved, session};
}
