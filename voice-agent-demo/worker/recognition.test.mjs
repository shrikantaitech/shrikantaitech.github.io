import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from './worker.js';

// A structural WAV fixture with an empty PCM frame. No real recordings or API calls.
const clip = Buffer.alloc(1324);
clip.write('RIFF'); clip.writeUInt32LE(clip.length-8,4); clip.write('WAVEfmt ',8);
clip.writeUInt32LE(16,16); clip.writeUInt16LE(1,20); clip.writeUInt16LE(1,22);
clip.writeUInt32LE(16000,24); clip.writeUInt32LE(32000,28);
clip.writeUInt16LE(2,32); clip.writeUInt16LE(16,34);
clip.write('data',36); clip.writeUInt32LE(clip.length-44,40);
const config = JSON.parse(readFileSync(new URL('wrangler.toml',import.meta.url),'utf8').split("STT_CONFIG = '''")[1].split("'''")[0]);
const origin = 'https://example.org';
const text = 'माझी appointment कल शाम को आहे';
const gemini = value => ({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]});
const setup = (t, replies, overrides={}) => {
  const calls = [], charges = [];
  const env = {
    STT_CONFIG:structuredClone(config),
    SARVAM_API_KEY:'fake-s', GEMINI_API_KEY:'fake-g', OPENAI_API_KEY:'fake-o', XAI_API_KEY:'fake-x',
    CLIENTS:JSON.stringify({demo:{origins:[origin],capPaise:100}}),
    METER:{idFromName:n=>n,get:n=>({fetch:async (_,init)=>{
      const {add,cap}=JSON.parse(init.body);
      if(n==='global') charges.push(add);
      return Response.json({ok:charges.reduce((a,b)=>a+b,0)<=cap});
    }})}, ...overrides
  };
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls.push({url,init});
    const reply = replies.shift();
    if(typeof reply==='function') return reply(init.signal);
    return typeof reply==='number' ? new Response('private provider error',{status:reply}) : Response.json(reply);
  });
  const run = (audio=clip, query='?recognition=auto', signal) => {
    const form = new FormData();
    form.append('file',new Blob([audio],{type:'audio/wav'}),'input.wav');
    form.append('model','client-controlled');
    return worker.fetch(new Request('https://worker.example/sarvam/speech-to-text'+query,{
      method:'POST',headers:{Origin:origin},body:form,signal
    }),env);
  };
  return {run,calls,charges,env};
};

test('first good turn wins, regardless of low language detection confidence',async t=>{
  const {run,calls,charges}=setup(t,[{transcript:text,language_probability:0.1,language_code:'mr-IN'}]);
  assert.deepEqual(await (await run()).json(),{transcript:text,language_code:'mr',retryable:true});
  assert.equal(calls.length,1);
  assert.equal(calls[0].init.body.get('model'),config.providers[0].model);
  assert.equal(calls[0].init.body.get('mode'),'codemix');
  assert.equal(charges.length,1);
});

test('same clip reaches Grok after outage, unclear Gemini and low-confidence OpenAI',async t=>{
  const {run,calls,charges}=setup(t,[429,gemini({transcript:'',language:'hi'}),{text:'guess',logprobs:[{logprob:-4}]},{text,language:'hi-IN'}]);
  const response=await run();
  assert.deepEqual(await response.json(),{transcript:text,language_code:'hi'});
  assert.deepEqual(calls.map(c=>new URL(c.url).hostname),['api.sarvam.ai','generativelanguage.googleapis.com','api.openai.com','api.grok.com']);
  assert.deepEqual(charges,config.providers.map(p=>p.paisePerSecond));
  for(const [i,c] of calls.entries()){
    const {body,headers}=c.init;
    assert.equal(c.init.redirect,'error');
    assert.ok(!c.url.includes('fake-'));
    if(i===1){
      assert.equal(headers['x-goog-api-key'],'fake-g');
      assert.equal(JSON.parse(body).contents[0].parts[0].inlineData.data,clip.toString('base64'));
    } else {
      assert.deepEqual(Buffer.from(await body.get('file').arrayBuffer()),clip);
      assert.equal(body.get('model'),config.providers[i].model);
      if(i>1) assert.equal(headers.Authorization,i===2?'Bearer fake-o':'Bearer fake-x');
    }
  }
});

test('skip unconfigured providers without spending and support reordering',async t=>{
  const {run,calls,env,charges}=setup(t,[{text}],{SARVAM_API_KEY:'', XAI_API_KEY:''});
  env.STT_CONFIG.providers.reverse();
  assert.equal((await (await run()).json()).transcript,text);
  assert.equal(calls.length,1);
  assert.equal(charges.length,1);
  assert.match(calls[0].url,/openai/);
});

test('timeout advances to Gemini and stops on structured output',async t=>{
  const {run,calls,env}=setup(t,[
    signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('timeout')))),
    gemini({transcript:text,language:'mr'})
  ]);
  env.STT_CONFIG.providers[0].timeoutMs=10;
  assert.equal((await (await run()).json()).transcript,text);
  assert.equal(calls.length,2);
});
test('no guessed transcript on malformed or empty results',async t=>{
  const {run}=setup(t,[{transcript:'[noise]'},{candidates:[]},{text:'...'},{text:'noise',language:'de'}]);
  assert.equal((await (await run()).json()).transcript,'');
});
test('do not leak upstream errors or trigger retries after cancellation',async t=>{
  const controller=new AbortController();
  const {run,calls}=setup(t,[()=>{ controller.abort(); throw Error('private'); }]);
  const r=await run(clip,undefined,controller.signal);
  assert.equal(calls.length,1);
  assert.equal(r.status,502);
  assert.ok(!(await r.text()).includes('private'));
});
test('fail closed on missing meter, invalid input or kill switch, stop on budget',async t=>{
  const {run,calls,env}=setup(t,[500]);
  assert.equal((await run(Buffer.alloc(55))).status,400);
  env.KILL='1';
  assert.equal((await run()).status,402);
  env.KILL='0';
  env.GLOBAL_DAILY_PAISE='1';
  assert.equal((await run()).status,402);
  assert.equal(calls.length,1);
  delete env.METER;
  assert.equal((await run()).status,503);
  assert.equal(calls.length,1);
});
test('old page has no multi-provider retries',async t=>{
  const {run,calls}=setup(t,[500]);
  assert.equal((await run(clip,'')).status,500);
  assert.equal(calls.length,1);
});

test('one contextual retry skips the primary, with no further retry flag',async t=>{
  const {run,calls}=setup(t,[gemini({transcript:text,language:'mr'})]);
  assert.deepEqual(await (await run(clip,'?recognition=retry')).json(),{transcript:text,language_code:'mr'});
  assert.equal(calls.length,1);
  assert.match(calls[0].url,/generativelanguage/);
});
test('current deployment with only Sarvam makes one attempt without a retry flag',async t=>{
  const {run,calls}=setup(t,[{transcript:text}],{OPENAI_API_KEY:'',GEMINI_API_KEY:'',XAI_API_KEY:''});
  assert.deepEqual(await (await run()).json(),{transcript:text,language_code:''});
  assert.equal(calls.length,1);
});
