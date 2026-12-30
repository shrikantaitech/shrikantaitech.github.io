const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const {randomUUID}=require('node:crypto');
const {createBridge}=require('../src/exotel');
const {Dialogue,validSlot,phrases}=require('../src/phone-dialogue');
const clinic={name:'Test',language:'mr',dentist:'Dentist',duration:30,hours:{4:[600,1080]}};
const ticket={date:'2099-10-01',time:'11:00',name:'Demo',reason:'checkup'};
const talk=JSON.stringify({action:'talk',changes:ticket,lang:'mr',reply:''});
const accept=JSON.stringify({action:'accept',changes:{},lang:'mr',evidence:'हो चालेल'});
test('availability and consent checks fail closed',async()=>{
  assert.equal(validSlot(ticket,clinic,Date.now()),true);
  for(const patch of [{date:'2099-10-02'},{time:'18:00'},{time:'10:15'},{date:'2000-01-01'}])
    assert.equal(validSlot({...ticket,...patch},clinic,Date.now()),false);
  const first=new Dialogue(clinic,'9876543210',async()=>accept,assert.fail);
  await assert.rejects(first.turn('हो चालेल'));
  for(const result of ['busy','unknown','saved']){
    const turns=[talk,accept];
    const d=new Dialogue(clinic,'9876543210',async()=>turns.shift(),async()=>result);
    await d.turn('भेट हवी');
    assert.equal(await d.turn('हो चालेल'),phrases.mr[result==='saved'?'booked':result]);
    assert.equal(d.finished,result!=='busy');
  }
  const mismatch=[talk,accept];
  const d=new Dialogue(clinic,'9876543210',async()=>mismatch.shift(),assert.fail);
  await d.turn('भेट हवी');
  await assert.rejects(d.turn('नाही'));
});
test('Exotel bidirectional socket and DentalDesk acknowledgement', {timeout:7000},async t=>{
  let speech;
  const turns=[talk,accept], lines=[];
  const deskToken=randomUUID(),streamToken=randomUUID(),origin='https://desk.example';
  const server=createBridge({cfg:{sarvamApiKey:'test',budgetFile:'/tmp/'+randomUUID(),globalDailyPaise:5000},
    clinic,sid:'account',streamToken,deskToken,origin,
    stt:o=>{speech=o;return {feed(){},close(){}};},
    tts:async(cfg,text)=>{lines.push(text);return Buffer.alloc(333);},llm:async()=>turns.shift()});
  t.after(()=>server.close());
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const sockets=[];
  t.after(()=>{for(const ws of sockets)ws.terminate();});
  async function open(path){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+path,{origin});
    sockets.push(ws);await once(ws,'open');return ws;
  }
  const send=(ws,data)=>ws.send(JSON.stringify(data));
  const bad=await open('/desk');send(bad,{token:'wrong'});await once(bad,'close');
  const desk=await open('/desk');send(desk,{token:deskToken});await once(desk,'message');
  const call=await open('/exotel');
  const sid='stream';
  const marks=[];
  call.on('message',raw=>{
    const m=JSON.parse(raw);
    if(m.event==='media')assert.equal(Buffer.from(m.media.payload,'base64').length%320,0);
    if(m.event==='mark'){marks.push(m);send(call,m);}
  });
  send(call,{event:'start',stream_sid:sid,start:{account_sid:'account',call_sid:'call',from:'+919876543210',
    media_format:{sample_rate:'8000'},custom_parameters:{token:streamToken}}});
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  for(const text of ['भेट हवी','हो चालेल']){
    while(!marks.length)await wait(10);
    marks.shift();await wait(20);speech.onTranscript(text,true);
  }
  const job=JSON.parse((await once(desk,'message'))[0]);
  assert.equal(job.ticket.phone,'9876543210');
  assert.ok(!lines.includes(phrases.mr.booked));
  send(desk,{id:job.id,status:'saved'});
  await once(call,'close');
  assert.equal(lines.at(-1),phrases.mr.booked);
});
