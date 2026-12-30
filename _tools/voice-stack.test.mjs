import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = file => readFileSync(new URL('../voice-agent-demo/'+file, import.meta.url), 'utf8');
const script = source('index.html').match(/<script src="\.\/sarvam-call\.js[^>]+>/)[0];
const dataset = Object.fromEntries([...script.matchAll(/data-([a-z-]+)="([^"]+)"/g)].map(([,key,value]) =>
  [key.replace(/-(.)/g, (_,c) => c.toUpperCase()),value]));

function setup() {
  const sockets = [], results = [], partials = [];
  class Socket {
    constructor(url) { sockets.push(this); this.url = url; this.sent = []; this.readyState = 0; }
    open() { this.readyState = 1; this.onopen(); }
    send(str) { this.sent.push(JSON.parse(str)); }
    emit(event, data={}) { this.onmessage?.({data:JSON.stringify({event,...data})}); }
    close() { this.readyState = 3; }
  }
  class AudioContext {
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  const root = {WebSocket:Socket,AudioContext,document:{currentScript:{dataset}},Blob,URL,
    URLSearchParams,setTimeout,clearTimeout,btoa,atob,AbortController};
  runInNewContext(source('sarvam-call.js'),root);
  const call = new root.SarvamCall();
  call.detect = frame => frame[0] > 0;
  call.noise = .002;
  call.listen({start(){},preview:value=>partials.push(value),unclear(){},complete:(...args)=>results.push(args)});
  // Feed synthetic detector levels directly to the frame unit. Nothing is played or uploaded.
  function feed(count,active=true) {
    for(let i=0;i<count;i++) call.frame(new Float32Array(640).fill(active ? (i%2 ? .03 : .08) : 0));
  }
  return {call,sockets,results,partials,feed,root};
}
const tick = () => new Promise(resolve=>setImmediate(resolve));

test('silence stays local and a partial or early final does not advance a call',async()=>{
  const {call,sockets,results,partials,feed} = setup();
  feed(50,false);
  assert.equal(sockets.length,0);
  feed(10);
  const ws=sockets[0];
  assert.equal(ws.url.protocol,'wss:');
  assert.equal(ws.url.pathname,'/stt-live');
  assert.equal(ws.url.searchParams.get('l'),'auto');
  ws.open();
  assert.equal(ws.sent[0].event,'audio_input');
  ws.emit('transcript.partial',{text:'हो'});
  ws.emit('transcript.final',{text:'हो',utterance_idx:0,language:'mr-IN'});
  feed(27,false);
  assert.equal(results.length,0);
  assert.deepEqual(partials,['हो']);
  feed(10); feed(45,false);
  assert.equal(ws.sent.at(-1).event,'end');
  ws.emit('transcript.final',{text:'पण वेळ बदला',utterance_idx:1,language:'mr-IN'});
  ws.emit('session.end');
  await tick();
  assert.equal(results.length,1);
  assert.equal(results[0][2].text,'हो पण वेळ बदला');
  assert.equal(results[0][2].lang,'mr');
  const raw=Buffer.concat(ws.sent.slice(0,-1).map(m=>Buffer.from(m.audio,'base64')));
  const wav=Buffer.from(await results[0][0].arrayBuffer());
  assert.equal(wav.toString('ascii',0,4),'RIFF');
  assert.deepEqual(raw.subarray(0,wav.length-44),wav.subarray(44));
  call.close();
});

test('a lost connection returns the full clip, never the partial transcript',async()=>{
  const {sockets,results,feed}=setup();
  feed(10); const ws=sockets[0]; ws.open();
  ws.emit('transcript.partial',{text:'yes'});
  ws.onerror(); feed(45,false); await tick();
  assert.equal(results.length,1);
  assert.equal(results[0][2],null);
  assert.equal(results[0][0].type,'audio/wav');
});

test('closing the call while draining cancels a pending result',async()=>{
  const {call,sockets,results,feed}=setup();
  feed(10); const ws=sockets[0]; ws.open();
  feed(45,false);
  call.close(); ws.emit('session.end'); await tick();
  assert.equal(ws.readyState,3);
  assert.equal(results.length,0);
});

test('Sarvam conversation model asks only for the requested field',async()=>{
  const {call}=setup();
  let response='तुमचं नाव सांगाल का?';
  call.post=async(path,body)=>{
    const data=JSON.parse(body);
    assert.equal(path,'v1/chat/completions');
    assert.equal(data.model,'sarvam-105b-conversations');
    assert.deepEqual(JSON.parse(data.messages[1].content),{language:'mr-IN',ask:'name',received:['reason']});
    return {choices:[{message:{content:response}}]};
  };
  assert.equal(await call.question('name','mr-IN',['reason']),response);
  for (response of ['Your name?', 'तुमचा नंबर सांगा?', 'तुमचं नाव आणि नंबर सांगाल का?', 'तुमची वेळ निश्चित केली. नाव काय?']) {
    assert.equal(await call.question('name','mr-IN',['reason']),null);
  }
  assert.equal(await call.question('confirm','mr-IN',[]),null);
});

test('Bulbul v4 Flash receives the language and matching persona',async()=>{
  const {call}=setup();
  for(const code of ['mr','hi','en']){
    let request;
    call.post=async(path,body)=>{ request={path,...JSON.parse(body)}; throw Error('mock stop'); };
    await assert.rejects(call.speak('fixture',code+'-IN'),/mock stop/);
    assert.equal(request.path,'text-to-speech');
    assert.equal(request.model,'bulbul:v4-flash');
    assert.equal(request.language_code,code+'-IN');
    assert.ok(request.speaker.includes('_'+code+'_'));
  }
});

test('temporary speech outages are isolated and budget caps still apply', async () => {
  const {root,call} = setup();
  let status = 503;
  root.fetch = async () => ({ok:status === 200,status,json:async () => 'ok'});
  await assert.rejects(call.post('text-to-speech','{}'));
  assert.ok(!call.limited);
  status = 200;
  assert.equal(await call.post('speech-to-text','{}'), 'ok');
  await assert.rejects(call.post('text-to-speech','{}'), /cooling down/);
  call.cooldowns.set('text-to-speech',0);
  assert.equal(await call.post('text-to-speech','{}'), 'ok');
  status = 402;
  await assert.rejects(call.post('text-to-speech','{}'));
  assert.equal(call.limited,true);
  call.close();
});

test('short Marathi yes reaches recognition while a click stays local', () => {
  const {call,feed,sockets} = setup();
  call.listen({short:true,start(){},unclear(){}});
  feed(1); feed(15,false);
  assert.equal(sockets.length,0);
  feed(3);
  assert.equal(sockets.length,1);
  call.close();
});

function conversation() {
  const html = source('index.html');
  const section = (start,end) => html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
  const noop = () => {};
  const S = {active:true,lang:'mr',step:'confirm',languageSet:true,
    data:{slot:{day:'tomorrow',h:17,min:0},name:'Demo',phone:'9876543210',reason:'checkup'}};
  const context = {S, CONFIG:{openHour:10,closeHour:20},typed:{value:''},elSub:{},
    interrupt:noop,caption:noop,clearChips:noop,setStatus:noop,updateTicket:noop,
    setStep(step){S.step=step},submitLead(){S.sentCount++;return new Promise(noop)},
    resetTicket:noop,ask:noop,say(value){S.prompt=value},retryListen(){S.discarded=true},
    T(){return context.L[S.lang]}};
  S.sentCount=0;
  runInNewContext([source('voice-turns.js'),section('var L =','var PLACEHOLDER'),
    section('var NUMW','function stopListening'),section('function speechKey','function payload'),
    section('function handle(text','function summaryText')].join('\n'),context);
  S.lastPrompt=context.speechKey('उद्या संध्याकाळी पाच वाजता तुम्हाला चालेल का?');
  return context;
}

test('one spoken answer confirms the displayed slot exactly once', () => {
  for (const line of ['हो','तेच चालेल','हो, उद्या संध्याकाळी पाच वाजता चालेल',
    'उद्या ५:०० PM कन्फर्म करा','हो पाच वाजता','हाँ कल शाम को पाँच बजे ठीक है','yes tomorrow at five pm']) {
    const {S,receiveSpeech}=conversation();
    receiveSpeech(line);
    receiveSpeech(line);
    assert.equal(S.sentCount,1,line);
  }
});

test('echoes, bare times, vetoes and corrections never submit', () => {
  for (const line of ['उद्या संध्याकाळी पाच वाजता तुम्हाला चालेल का?', 'उद्या 5:00 PM',
    'उद्या संध्याकाळी पाच वाजता','पाच वाजता नको','हो उद्या सहा वाजता','हो पण अजून ठरलं नाही']) {
    const {S,receiveSpeech}=conversation();
    receiveSpeech(line);
    assert.equal(S.sentCount,0,line);
    if (line==='उद्या संध्याकाळी पाच वाजता') assert.ok(S.prompt && !S.discarded);
    if (line==='हो उद्या सहा वाजता') assert.equal(S.data.slot.h,18);
  }
});

test('all displayed choices work as labels and spoken Marathi', () => {
  for (const [day,h,line] of [['tomorrow',11,'उद्या सकाळी अकरा वाजता'],
    ['tomorrow',17,'उद्या संध्याकाळी पाच वाजता'],['today',18,'आज संध्याकाळी सहा वाजता']]) {
    for (const spoken of [true,false]) {
      const {S,receiveSpeech,slotText}=conversation();
      S.step='slot';
      delete S.data.slot;
      receiveSpeech(spoken ? line : slotText({day,h,min:0},'mr'));
      assert.equal(S.step,'confirm',line);
      assert.equal(S.data.slot.day,day);
      assert.equal(S.data.slot.h,h);
      receiveSpeech('हो '+line+' चालेल');
      assert.equal(S.sentCount,1,line);
    }
  }
});
