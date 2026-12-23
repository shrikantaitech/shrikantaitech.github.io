import test from 'node:test';
import assert from 'node:assert/strict';
import {createVault, unlock, changeAccess, saveVault} from '../js/vault.js';

const pass = 'test owner example only';
const staff = 'test member example only';
const clinic = {
  patients:[{id:'p1', fullName:'Example Patient',mobile:'0000000000',allergies:'private allergy'}],
  appointments:[{id:'a1',patientId:'p1',dentistName:'Example dentist',date:'2026-04-10',time:'09:00',durationMins:30,status:'Confirmed',notes:'private observation',treatmentType:'private treatment'}],
  clinicalRecords:[{text:'private prescription'}],
  invoices:[{id:'private invoice'}], nextInvoiceSeq:1002,
  settings:{dentists:[{name:'Example dentist',phone:'private staff line'}]}
};

test('stored packet protects data, binds roles and rejects damage', async () => {
  await assert.rejects(createVault('boss','short',clinic));
  const v = await createVault('boss',pass,clinic);
  const raw = JSON.stringify(v);
  for (const text of ['Example Patient','0000000000','private',pass]) assert(!raw.includes(text));
  await assert.rejects(unlock(v,'boss',staff));
  assert.deepEqual((await unlock(v,'Boss',pass)).state,clinic);
  const altered = structuredClone(v);
  altered.users[0].role = 'reception';
  await assert.rejects(unlock(altered,'boss',pass));
  const mixed = structuredClone(v);
  mixed.boxes.office = mixed.boxes.care;
  await assert.rejects(unlock(mixed,'boss',pass));
});

test('staff receive only authorised keys and edits preserve other compartments', async () => {
  let v = await createVault('boss',pass,clinic,{archived:'private legacy'});
  for (const role of ['reception','dentist']) {
    v = await changeAccess(v,'boss',pass,{type:'add',name:role,role,password:staff});
  }
  await assert.rejects(changeAccess(v,'boss',pass,{type:'add',name:'another',role:'owner',password:staff}));
  const desk = await unlock(v,'reception',staff);
  assert.deepEqual(Object.keys(desk.keys),['schedule']);
  assert(!JSON.stringify(desk).includes('private'));
  await assert.rejects(changeAccess(v,'reception',staff,{type:'remove',name:'dentist'}));
  desk.state.visits[0].status = 'Checked in';
  const before = v.boxes;
  v = await saveVault(v,desk,desk.state);
  assert.deepEqual(v.boxes.care,before.care);
  assert.deepEqual(v.boxes.office,before.office);
  assert.notEqual(v.boxes.schedule.iv,before.schedule.iv);
  const dentist = await unlock(v,'dentist',staff);
  assert.deepEqual(Object.keys(dentist.keys),['schedule','care']);
  assert.deepEqual(dentist.state.invoices,[]);
  assert.equal(dentist.state.appointments[0].notes,'private observation');
  assert.equal(dentist.state.appointments[0].status,'Checked in');
  dentist.state.patients[0].fullName='Edited';
  v = await saveVault(v,dentist,dentist.state);
  assert.deepEqual(v.boxes.office,before.office);
  v = await changeAccess(v,'boss',pass,{type:'remove',name:'reception'});
  await assert.rejects(unlock(v,'reception',staff));
  const owner = await unlock(v,'boss',pass);
  assert.notEqual(owner.keys.schedule,desk.keys.schedule);
  assert.deepEqual(owner.state.invoices,clinic.invoices);
  assert.equal(owner.office.legacy.archived,'private legacy');
  assert.equal(owner.state.patients[0].fullName,'Edited');
  assert.equal((await unlock(v,'dentist',staff)).keys.care,owner.keys.care);
  const changed = await changeAccess(v,'dentist',staff,{type:'password',password:'a changed test password'});
  await assert.rejects(unlock(changed,'dentist',staff));
  assert.equal((await unlock(changed,'dentist','a changed test password')).role,'dentist');
});

test('clinical storage refuses management operations without owner access', async () => {
  const store = await import('../js/storage.js');
  assert.throws(store.getState, /locked/);
  const data = store.buildEmptyDataset();
  store.initStorage(data, null, 'dentist');
  for (const operation of [
    () => store.deletePatient('p1'), () => store.clearAllData(),
    () => store.updateSettings({clinicName:'Other'}), () => store.saveInvoice({}),
    () => store.restoreFromBackup(data), () => store.deleteInvoice('i1')
  ]) assert.throws(operation, /Owner access required/);
  const slot = clinic.appointments[0];
  assert.equal(store.checkAppointmentConflict({...slot,time:'09:10'}, null, [slot]),slot);
  assert.equal(store.checkAppointmentConflict({...slot,time:'09:30'}, null, [slot]),null);
});
