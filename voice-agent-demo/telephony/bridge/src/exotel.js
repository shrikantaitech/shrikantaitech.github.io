'use strict';
const http=require('node:http');
const {randomUUID}=require('node:crypto');
const {WebSocketServer}=require('ws');
const {Dialogue,phrases}=require('./phone-dialogue');
const {RealtimeSTT}=require('./stt');
const {resamplePCM16}=require('./audio-util');
const {speak}=require('./tts');
const {Budget}=require('./budget');
const {makeLlmClient}=require('./llm');

function createBridge({cfg,clinic,sid,streamToken,deskToken,origin,stt=opts=>new RealtimeSTT(opts),tts=speak,llm}) {
  const phoneEnabled=!!(sid && cfg.sarvamApiKey && clinic.name);
  if(!origin || !deskToken || deskToken.length<32 || (phoneEnabled && (!streamToken || streamToken.length<32 ||
    deskToken===streamToken || !clinic.name || !clinic.dentist || !Object.hasOwn(phrases,clinic.language) ||
    !Number.isInteger(clinic.duration) || clinic.duration<10 || clinic.duration>240 ||
    !Object.keys(clinic.hours).length || !Object.entries(clinic.hours).every(([day,h])=>/^[0-6]$/.test(day) &&
      Array.isArray(h) && h.length===2 && h.every(Number.isInteger) && h[0]>=0 && h[1]<=1440 && h[0]<h[1])))) throw Error('Invalid Exotel or clinic configuration');
  const budget=new Budget({file:cfg.budgetFile,globalDailyPaise:cfg.globalDailyPaise,kill:cfg.kill,
    costPerTtsChar:cfg.costTtsPerChar,costPerSttSec:cfg.costSttPerSec,costPerLlmReq:cfg.costLlmPerReq});
  const cap=cfg.globalDailyPaise*31;
  const chat=llm || makeLlmClient(cfg,budget,'clinic',cap);
  const pending=new Map(), calls=new Set();
  let desk;
  const {calendar,handler}=require('./calendar');
  const database=calendar({connection:process.env.DEMO_DATABASE_URL});
  const schedule=handler(origin,database);
  const server=http.createServer((req,res)=>{
    if(req.url==='/demo-calendar' && !cfg.kill)return schedule(req,res);
    const ready=desk?.readyState===1 && !cfg.kill;
    res.writeHead(req.url==='/health'?200:req.url==='/ready'?(ready?200:503):404);
    res.end(JSON.stringify({ready,browserRelay:!cfg.kill}));
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:65536});
  const relay=require('./browser-relay').browserRelay(wss,origin,deskToken);
  server.on('upgrade',(req,socket,head)=>{
    const path=req.url.split('?')[0];
    if(!cfg.kill && relay(req,socket,head,path))return;
    if(!phoneEnabled || cfg.kill || wss.clients.size>=32 || !['/desk','/exotel'].includes(path) ||
      (path==='/desk' && req.headers.origin!==origin)) return socket.destroy();
    wss.handleUpgrade(req,socket,head,ws=>connect(ws,path));
  });
  function book(ticket){
    if(desk?.readyState!==1) return 'unknown';
    const id=randomUUID();
    return new Promise(resolve=>{
      const timer=setTimeout(()=>complete('unknown'),8000);
      function complete(status){clearTimeout(timer);pending.delete(id);resolve(status);}
      pending.set(id,complete);
      desk.send(JSON.stringify({id,ticket,dentist:clinic.dentist,duration:clinic.duration,expires:Date.now()+7500}));
    });
  }
  function connect(ws,path){
    let stream,call,dialog,mic,mark,bytes=0,busy=false,closed=false,timeout,buffer='',debounce;
    const send=data=>ws.send(JSON.stringify({...data,stream_sid:stream}));
    const deadline=ms=>{clearTimeout(timeout);timeout=setTimeout(end,ms);};
    const lifetime=path==='/exotel'?setTimeout(end,360000):null;
    deadline(8000);
    function end(){
      if(closed)return;
      closed=true;
      clearTimeout(timeout);clearTimeout(lifetime);clearTimeout(debounce);
      if(desk===ws){desk=null;for(const done of pending.values())done('unknown');}
      if(call) calls.delete(call);
      mic?.close();
      if(ws.readyState===1){if(stream)send({event:'stop'});ws.close();}
    }
    ws.on('close',end);ws.on('error',end);
    async function say(text){
      if(!text || !budget.allow('tts',text,'clinic',cap))return end();
      const pcm=await tts(cfg,text,'ai',dialog.lang,rate);
      if(closed)return;
      const unit=rate/25;
      for(let i=0;i<pcm.length;i+=unit*5){
        const chunk=pcm.subarray(i,i+unit*5);
        const padded=Buffer.alloc(Math.ceil(chunk.length/unit)*unit);
        chunk.copy(padded);
        send({event:'media',media:{payload:padded.toString('base64')}});
      }
      mark=randomUUID();
      send({event:'mark',mark:{name:mark}});
      deadline(10000+pcm.length*500/rate);
    }
    async function processTurn(){
      if(closed || busy || mark || !buffer)return;
      busy=true;deadline(35000);
      const input=buffer;buffer='';
      try {
        const reply=await dialog.turn(input,()=>!closed);
        if(!closed)await say(reply);
      } catch {
        dialog.finished=true;
        if(!closed)await say(phrases[dialog.lang].unknown).catch(end);
      }
    }
    function transcript(text,final){
      if(closed || !final || !text.trim() || dialog.finished || (busy && !mark))return;
      if(mark){
        send({event:'clear'}); mark=null;busy=false;
        dialog.confirming=false;
      }
      buffer=(buffer+' '+text.trim()).trim().slice(0,700);
      clearTimeout(debounce);debounce=setTimeout(processTurn,350);
    }
    let rate;
    ws.on('message',raw=>{
      try{
        const msg=JSON.parse(raw);
        if(path==='/desk'){
          if(desk!==ws){
            if(desk || msg.token!==deskToken)return end();
            desk=ws;clearTimeout(timeout);ws.send(JSON.stringify({ready:true}));return;
          }
          pending.get(msg.id)?.(msg.status);
          return;
        }
        if(msg.event==='connected')return;
        if(msg.event==='start'){
          const s=msg.start;
          rate=Number(s.media_format.sample_rate);
          if(stream || s.account_sid!==sid || s.custom_parameters?.token!==streamToken ||
            ![8000,16000].includes(rate) || !s.call_sid || calls.has(s.call_sid) ||
            !(msg.stream_sid || s.stream_sid))return end();
          stream=msg.stream_sid || s.stream_sid;
          call=s.call_sid;calls.add(call);
          const phone=/^(?:\+?91|0)?([6-9]\d{9})$/.exec(s.from || '')?.[1];
          dialog=new Dialogue(clinic,phone,chat,book);
          busy=true;deadline(30000);
          mic=stt({apiKey:cfg.sarvamApiKey,languageCode:'auto',silenceMs:cfg.sttSilenceMs,onTranscript:transcript,onError:end});
          say(dialog.last).catch(end);return;
        }
        if(!stream || msg.stream_sid!==stream || msg.event==='stop')return end();
        if(msg.event==='mark' && mark && msg.mark?.name===mark){
          mark=null;busy=false;
          if(dialog.finished)return end();
          deadline(25000);
        }
        if(msg.event==='media' && !dialog.finished && (!busy || mark)){
          const audio=Buffer.from(msg.media.payload,'base64');
          if(!audio.length || audio.length%2)return end();
          if(bytes<audio.length){
            if(!budget.allow('stt',5,'clinic',cap))return end();
            bytes+=rate*10;
          }
          bytes-=audio.length;
          mic.feed(rate===16000?audio:resamplePCM16(audio,rate,16000));
        }
      }catch{end();}
    });
  }
  const ping=setInterval(()=>{for(const ws of wss.clients){
    if(ws.stale){ws.terminate();continue;}
    ws.stale=true;ws.once('pong',()=>{ws.stale=false;});ws.ping();
  }},25000);
  ping.unref();
  server.on('close',()=>clearInterval(ping));
  server.on('close',()=>database.close());
  return server;
}
if(require.main===module){
  const {config:cfg}=require('./config');
  const env=process.env;
  const required=['DESK_TOKEN','DESK_ORIGIN'];
  if(required.some(key=>!env[key])){
    console.warn('Waiting for settings:',required.filter(key=>!env[key]).join(', '));
    http.createServer((req,res)=>{
      res.writeHead(req.url==='/health'?200:503,{'Content-Type':'application/json'});
      res.end(JSON.stringify({ready:false,status:'setup required'}));
    }).listen(Number(env.PORT)||8080);
  } else createBridge({cfg,clinic:JSON.parse(env.CLINIC_JSON || '{}'),sid:env.EXOTEL_ACCOUNT_SID,
    streamToken:env.EXOTEL_STREAM_TOKEN,deskToken:env.DESK_TOKEN,origin:env.DESK_ORIGIN})
    .listen(Number(env.PORT)||8080);
}
module.exports={createBridge};
