const test=require('node:test');
const assert=require('node:assert/strict');
test('DentalDesk requires a durable write and rejects overlaps, stale requests and mismatched patients',async()=>{
  const db=await import('../../../../dentaldesk/js/storage.js');
  const {reserve}=await import('../../../../dentaldesk/js/phone-booking.js');
  const data=db.buildEmptyDataset();
  data.settings.dentists=[{name:'Test'}];
  db.initStorage(data,()=>{},'owner');
  const message={dentist:'Test',duration:30,expires:Date.now()+5000,
    ticket:{name:'Example',reason:'Checkup',phone:'9876543210',date:'2099-10-01',time:'11:00'}};
  const ok=async()=>true;
  assert.equal(await reserve({...message,expires:1},ok),'unknown');
  assert.equal(await reserve(message,ok),'saved');
  assert.equal(await reserve(message,ok),'busy');
  message.ticket.time='11:15';
  assert.equal(await reserve(message,ok),'busy');
  message.ticket.time='12:00';
  message.ticket.name='Other';
  assert.equal(await reserve(message,ok),'unknown');
  message.ticket.name='Example';
  assert.equal(await reserve(message,async()=>false),'unknown');
  assert.equal(data.patients.length,1);
  assert.equal(data.patients[0].lastVisitDate,'');
});
test('a saved phone appointment survives an encrypted DentalDesk round trip',async()=>{
  const db=await import('../../../../dentaldesk/js/storage.js');
  const {reserve}=await import('../../../../dentaldesk/js/phone-booking.js');
  const {createVault,unlock,saveVault}=await import('../../../../dentaldesk/js/vault.js');
  const data=db.buildEmptyDataset();
  data.settings.dentists=[{name:'Test'}];
  const password='temporary test data only';
  let packet=await createVault('owner',password,data);
  const session=await unlock(packet,'owner',password);
  let writes=Promise.resolve();
  db.initStorage(session.state,state=>{
    const snapshot=structuredClone(state);
    writes=writes.then(async()=>{packet=await saveVault(packet,session,snapshot);});
  },'owner');
  const request={dentist:'Test',duration:30,expires:Date.now()+5000,
    ticket:{name:'Test caller',reason:'Checkup',phone:'9876543210',date:'2099-10-01',time:'11:00'}};
  assert.equal(await reserve(request,async()=>{await writes;return true;}),'saved');
  const {state}=await unlock(packet,'owner',password);
  assert.equal(state.appointments.length,1);
  assert.equal(state.appointments[0].patientId,state.patients[0].id);
  assert.equal(state.appointments[0].time,'11:00');
});
