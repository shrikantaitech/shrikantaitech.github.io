import {getSettings,getAppointments,saveAppointment,checkAppointmentConflict,updateAppointmentStatus,getPatientById} from './storage.js';
import {reserve} from './phone-booking.js';

export function available(config,now=Date.now()){
  const {dentistName,date,durationMins,start,end}=config;
  const result=[];
  if(!getSettings().dentists.some(d=>d.name===dentistName) || !Number.isInteger(durationMins) || durationMins<10 || durationMins>240 ||
      !Number.isInteger(start) || !Number.isInteger(end) || start<0 || end>1440)return result;
  for(let i=start;i+durationMins<=end;i+=durationMins){
    const time=String(Math.floor(i/60)).padStart(2,'0')+':'+String(i%60).padStart(2,'0');
    const slot={date,time,dentistName,durationMins};
    if(Date.parse(date+'T'+time+':00+05:30')>now && !checkAppointmentConflict(slot))result.push(time);
  }
  return result;
}
export function info(c){
  return {clinic:getSettings().clinicName,dentist:c.dentistName,date:c.date,times:available(c),current:c.current || null};
}
export async function applyVisit(c,m,flush){
  if(!Number.isFinite(m.expires) || Date.now()>m.expires || c.closed)return 'unknown';
  const {date,dentistName,durationMins}=c;
  if(m.action!=='cancel' && !available(c).includes(m.slot))return 'busy';
  if(m.action==='book' && !c.id){
    const ticket={phone:m.phone,name:m.name,date,time:m.slot,reason:'Browser appointment'};
    const result=await reserve({ticket,dentist:dentistName,duration:durationMins,expires:m.expires},flush);
    if(result!=='saved')return result;
    const visit=getAppointments().find(a=>a.date===date && a.time===m.slot && a.dentistName===dentistName &&
      a.status==='Scheduled' && a.notes==='Aditi phone request · Browser appointment' &&
      getPatientById(a.patientId)?.mobile.replace(/\D/g,'').slice(-10)===ticket.phone);
    if(!visit)return 'unknown';
    c.id=visit.id;c.patient=visit.patientId;c.current=m.slot;
    return 'saved';
  }
  const visit=getAppointments().find(a=>a.id===c.id && a.patientId===c.patient);
  if(!visit || visit.status!=='Scheduled' || visit.date!==date || visit.time!==c.current ||
    visit.dentistName!==dentistName || Date.parse(date+'T'+visit.time+':00+05:30')<=Date.now())return 'unknown';
  if(m.action==='cancel'){
    c.closed=true;
    const patient=getPatientById(visit.patientId);
    if(patient.nextVisitDate===date)patient.nextVisitDate=getAppointments().filter(a=>a.patientId===patient.id &&
      a.id!==visit.id && ['Scheduled','Confirmed'].includes(a.status) && a.date>=date).map(a=>a.date).sort()[0] || '';
    updateAppointmentStatus(visit.id,'Cancelled');
    return await flush()?'cancelled':'unknown';
  }
  if(m.action!=='move' || !saveAppointment({...visit,time:m.slot},visit.id).ok)return 'unknown';
  c.current=m.slot;
  return await flush()?'moved':'unknown';
}

export function browserVisits(actions,flush,enabled){
  const endpoint=document.querySelector('meta[name="aditi-bridge"]')?.content;
  if(!endpoint)return;
  const button=document.createElement('button');
  button.textContent='Browser bookings';actions.prepend(button);
  const panel=document.createElement('dialog');
  panel.className='vault-ui visit-panel';
  panel.innerHTML=`<form><h3>Private booking link</h3>
  <p>One patient per link. Only share privately. The link allows booking, moving and cancelling one visit while this workspace stays unlocked, for up to 30 minutes.</p>
  <label>Dentist<select required></select></label>
  <label>Date (India)<input type="date" required></label>
  <label>From<input type="time" required></label>
  <label>Until<input type="time" required></label>
  <label>Minutes per visit<input type="number" min="10" max="240" value="30" required></label>
  <label>Render DESK_TOKEN<input type="password" minlength="32" autocomplete="off" required></label>
  <button class="v-primary">Create link</button></form><p role="status"></p>
  <input readonly aria-label="Private link" hidden><button id="visitCopy" hidden>Copy link</button>
  <button id="visitClose">Close</button><button id="visitEnd" hidden>Revoke link</button>`;
  document.body.append(panel);
  const q=s=>panel.querySelector(s), status=q('p[role]'),link=q('input[readonly]');
  let socket;
  const close=()=>{socket?.close();socket=null;link.value='';q('form').hidden=false;
    q('#visitCopy').hidden=q('#visitEnd').hidden=link.hidden=true;button.textContent='Browser bookings';};
  button.onclick=()=>{
    if(!socket){
      q('select').replaceChildren(...getSettings().dentists.map(d=>new Option(d.name,d.name)));
      status.textContent='';
    }
    panel.showModal();
  };
  q('#visitClose').onclick=()=>panel.close();
  q('#visitEnd').onclick=()=>{close();panel.close();};
  q('#visitCopy').onclick=()=>navigator.clipboard.writeText(link.value).then(()=>status.textContent='Copied').catch(()=>link.select());
  q('form').onsubmit=e=>{
    e.preventDefault();
    if(socket || !enabled())return;
    const [date,start,end,duration,password]=panel.querySelectorAll('form input');
    const c={date:date.value,start:start.valueAsNumber/60000,end:end.valueAsNumber/60000,
      dentistName:q('select').value,durationMins:duration.valueAsNumber};
    if(!available(c).length){status.textContent='No future openings in this window.';return;}
    const ws=socket=new WebSocket(endpoint.replace(/\/desk$/,'/office'));
    const token=password.value;password.value='';q('form').hidden=true;
    status.textContent='Connecting…';
    ws.onopen=()=>ws.send(JSON.stringify({token}));
    ws.onclose=()=>{if(socket===ws){close();status.textContent='Link closed. Check the appointment book.';}};
    ws.onmessage=async event=>{
      if(!enabled() || socket!==ws)return ws.close();
      const m=JSON.parse(event.data);
      if(m.ready)return ws.send(JSON.stringify({invite:info(c)}));
      if(m.created){
        c.invitation=m.created;
        link.value=new URL('../voice-agent-demo/visit.html#'+m.created,document.baseURI).href;
        link.hidden=q('#visitCopy').hidden=q('#visitEnd').hidden=false;
        button.textContent='Booking link active';status.textContent='Locking DentalDesk revokes access.';
        setTimeout(()=>ws.close(),1800000);return;
      }
      if(m.id!==c.invitation)return;
      let result='unknown';
      try{result=await applyVisit(c,m,flush);}catch{}
      if(ws.readyState===1)ws.send(JSON.stringify({id:m.id,request:m.request,status:result,info:info(c)}));
      status.textContent='Booking status · '+result;
      if(['unknown','cancelled'].includes(result))close();
    };
  };
  return ()=>{close();panel.remove();};
}
