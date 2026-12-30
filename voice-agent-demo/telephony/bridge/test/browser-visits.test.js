const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const {randomUUID}=require('node:crypto');
const {createBridge}=require('../src/exotel');

test('a private browser visit can book, move and cancel only its own appointment',async()=>{
  const db=await import('../../../../dentaldesk/js/storage.js');
  const {info,applyVisit}=await import('../../../../dentaldesk/js/browser-visits.js');
  const data=db.buildEmptyDataset();
  data.settings.dentists=[{name:'Test'}];
  db.initStorage(data,()=>{},'owner');
  const c={date:'2099-12-31',dentistName:'Test',durationMins:30,start:600,end:690};
  const guest={name:'Test',phone:'9876543210',expires:Date.now()+5000};
  const write=async()=>true;
  assert.deepEqual(info(c).times,['10:00','10:30','11:00']);
  const book={...guest,action:'book',slot:'10:00'};
  assert.equal(await applyVisit(c,book,write),'saved');
  assert.equal(await applyVisit(c,book,write),'busy');
  const other={...c,id:null};
  assert.equal(await applyVisit(other,{...guest,action:'cancel'},write),'unknown');
  assert.equal(await applyVisit(c,{...guest,action:'move',slot:'08:00'},write),'busy');
  assert.equal(await applyVisit(c,{...guest,action:'move',slot:'10:30'},write),'moved');
  assert.equal(data.appointments.length,1);
  assert.equal(data.appointments[0].time,'10:30');
  assert.equal(await applyVisit(c,{...guest,action:'cancel'},write),'cancelled');
  assert.equal(data.appointments[0].status,'Cancelled');
  assert.equal(await applyVisit(c,book,write),'unknown');
});

test('browser relay authenticates owner, rejects invalid links, waits for write and revokes on lock',{timeout:5000},async t=>{
  const origin='https://desk.example',token=randomUUID();
  const server=createBridge({cfg:{},clinic:{},origin,deskToken:token});
  const sockets=[];
  t.after(()=>{for(const ws of sockets)ws.terminate();server.close();});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  async function open(path){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+path,{origin});
    sockets.push(ws);await once(ws,'open');return ws;
  }
  const send=(ws,data)=>ws.send(JSON.stringify(data));
  const read=async ws=>JSON.parse((await once(ws,'message'))[0]);
  const invalid=await open('/office');send(invalid,{token:'x'});await once(invalid,'close');
  const owner=await open('/office');send(owner,{token});assert.ok((await read(owner)).ready);
  const info={times:['10:00']};
  send(owner,{invite:info});const {created}=await read(owner);
  const bad=await open('/visit');send(bad,{invitation:'fake'});await once(bad,'close');
  const guest=await open('/visit');send(guest,{invitation:created});
  assert.deepEqual((await read(guest)).info,info);
  send(guest,{action:'book',slot:'10:00',name:'Demo',phone:'9876543210'});
  const m=await read(owner);assert.equal(m.id,created);
  send(owner,{id:created,request:m.request,status:'saved',info});
  assert.equal((await read(guest)).status,'saved');
  owner.close();await once(guest,'close');
});
