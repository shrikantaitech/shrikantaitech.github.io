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
    createGain() { return {connect(){},gain:{setTargetAtTime(v){this.value=v;}}}; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  const root = {TextEncoder,WebSocket:Socket,AudioContext,document:{currentScript:{dataset}},Blob,URL,
    URLSearchParams,setTimeout,clearTimeout,btoa,atob,AbortController};
  runInNewContext(source('dialogue.js'),root);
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

test('chat receives caller context and proposes changes without mutating the ticket',async()=>{
  const {call}=setup();
  const ctx={language:'mr',clinic:{openHour:10,closeHour:20},ticket:{name:'Demo'},
    history:[{agent:'कधी याल?',caller:'उद्या'}],latest:'दुसरा पर्याय जमेल, फी किती आहे?',
    choices:[{day:'tomorrow',h:11,min:0},{day:'tomorrow',h:17,min:0}]};
  call.post=async(path,body)=>{
    assert.equal(path,'v1/chat/completions');
    const data=JSON.parse(body);
    assert.deepEqual(JSON.parse(data.messages[1].content),ctx);
    const turn={lang:'mr',action:'talk',changes:{slot:ctx.choices[1]},reply:'कशासाठी भेट हवी आहे?'};
    return {choices:[{message:{content:JSON.stringify(turn)}}]};
  };
  const result=await call.converse(ctx);
  assert.equal(result.data.slot.h,17);
  assert.equal(result.data.name,'Demo');
  assert.equal(ctx.ticket.slot,undefined);
  call.close();
});

test('barge-in keeps speech onset and ignores a short noise during playback',()=>{
  const {call,feed,sockets}=setup();
  let interrupted=0;
  call.player={stop(){},onended:null};
  call.listen({interrupt(){interrupted++},start(){},unclear(){}});
  feed(1);feed(12,false);
  assert.equal(interrupted,0);
  feed(8);
  assert.equal(interrupted,1);
  assert.equal(call.player,null);
  assert.ok(call.frames.length>=8);
  assert.equal(sockets.length,1);
  call.close();
});

test('quiet replies get louder without clipping, changing silence or amplifying cached audio twice',async()=>{
  const {call}=setup();
  const quiet=new Float32Array(24000);
  for(let i=4800;i<quiet.length;i++)quiet[i]=.025*Math.sin(2*Math.PI*200*i/24000);
  const right=quiet.slice();
  right[12000]=-.98;
  const buffer={sampleRate:24000,length:quiet.length,numberOfChannels:2,getChannelData:i=>[quiet,right][i]};
  call.ctx.state='running';
  call.ctx.decodeAudioData=async()=>buffer;
  call.ctx.createBufferSource=()=>({connect(output){assert.equal(output,call.output);},start(){},stop(){}});
  let requests=0;
  call.post=async()=>{requests++;return {audios:['AA==']};};
  const play=()=>call.speak('test','mr-IN',()=>{},()=>{});
  await play();
  assert.equal(quiet.slice(0,4800).every(x=>x===0),true);
  assert.ok(Math.max(...quiet)>.15);
  assert.ok(right.every(x=>Math.abs(x)<=.911));
  assert.ok(right[12000]<-.89);
  const snapshot=quiet.slice();
  call.cancelPlayback();
  await play();
  assert.equal(requests,1);
  assert.deepEqual(quiet,snapshot);
  call.setVolume(.45);
  assert.equal(call.output.gain.value,.45);
  call.close();
});
