import {getSettings,getPatients,checkAppointmentConflict,savePatient,saveAppointment} from './storage.js';
import {addMonths} from './utils.js';

// No directory, calendar or patient information is returned to the bridge.
export async function reserve(message, flush) {
  const {ticket,dentist,duration,expires} = message;
  if (!Number.isFinite(expires) || expires<Date.now() || !ticket ||
      !getSettings().dentists.some(d=>d.name===dentist) ||
      !Number.isInteger(duration) || duration<10 || duration>240) return 'unknown';
  const {phone,name,date,time,reason}=ticket;
  if (![name,reason,phone,date,time].every(x=>typeof x==='string' && x.trim() && x.length<=90) ||
      !/^[6-9]\d{9}$/.test(phone) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !(Date.parse(date+'T'+time+':00+05:30')>Date.now()) ||
      new Date(date).toISOString().slice(0,10)!==date) return 'unknown';
  const slot={dentistName:dentist,date,time,durationMins:duration};
  if(checkAppointmentConflict(slot)) return 'busy';
  const matches=getPatients().filter(p=>p.mobile.replace(/\D/g,'').slice(-10)===phone);
  if(matches.length>1 || (matches.length && matches[0].fullName.trim().toLowerCase()!==name.trim().toLowerCase())) return 'unknown';
  const patient=matches[0] || savePatient({fullName:name,mobile:phone,dentistName:dentist,
    nextRecallDate:addMonths(date,6),appointmentOnly:true}).patient;
  if(!patient) return 'unknown';
  const result=saveAppointment({...slot,patientId:patient.id,status:'Scheduled',notes:'Aditi phone request · '+reason});
  return result.ok && await flush() ? 'saved' : 'unknown';
}

export function phoneButton(actions,flush,enabled) {
  const endpoint=document.querySelector('meta[name="aditi-bridge"]')?.content;
  if(!endpoint || !endpoint.startsWith('wss://')) return;
  let socket;
  const button=document.createElement('button');
  button.textContent='Connect phone bookings';
  actions.prepend(button);
  button.onclick=()=>{
    if(socket){socket.close();return;}
    const form=document.createElement('dialog');
    form.innerHTML='<form method="dialog"><label>Phone booking access token<input type="password" autocomplete="off" required minlength="32"></label><button>Connect</button></form>';
    document.body.append(form);
    form.onclose=()=>form.remove();
    form.querySelector('form').onsubmit=()=>{
      if(!enabled())return;
      const token=form.querySelector('input').value;
      const ws=socket=new WebSocket(endpoint);
      button.textContent='Connecting…';
      ws.onopen=()=>ws.send(JSON.stringify({token}));
      ws.onclose=()=>{socket=null;button.textContent='Connect phone bookings';};
      ws.onmessage=async event=>{
        if(!enabled() || ws.readyState!==1)return ws.close();
        const message=JSON.parse(event.data);
        if(message.ready){button.textContent='Phone online · disconnect';return;}
        let status='unknown';
        try {status=await reserve(message,flush);} catch {}
        if(ws.readyState===1)ws.send(JSON.stringify({id:message.id,status}));
      };
    };
    form.showModal();
  };
  return ()=>socket?.close();
}
