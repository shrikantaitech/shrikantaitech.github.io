(function(root){
  'use strict';
  const endpoint='https://shrikantai-aditi-exotel.onrender.com/demo-calendar';
  let key;
  function identity(){
    if(key)return key;
    const id='aditi-demo-calendar-v1';
    const saved=localStorage.getItem(id);
    key=saved || crypto.randomUUID();
    if(!saved)localStorage.setItem(id,key);
    return key;
  }
  function parts(slot){
    return {day:slot.slice(0,10),h:Number(slot.slice(11,13)),min:Number(slot.slice(14))};
  }
  function iso(s,today){
    const offset=['today','tomorrow','dayafter'].indexOf(s.day);
    const date=offset<0?s.day:new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
    return date+'T'+String(s.h).padStart(2,'0')+':'+String(s.min).padStart(2,'0');
  }
  async function call(action,date,slot,revision){
    const body={key:identity(),action,date,slot,revision,request:crypto.randomUUID()};
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(30000),credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Calendar unavailable');
    const data=await response.json();
    if(!data.demo || !Array.isArray(data.available))throw Error('Invalid calendar response');
    return data;
  }
  root.DemoCalendar={call,parts,iso};
})(globalThis);
