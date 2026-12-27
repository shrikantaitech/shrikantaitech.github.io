import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function element(){
  return {children:[],attrs:{},listeners:{},classList:{add(){},toggle(){},contains(){return false}},
    addEventListener(n,f){this.listeners[n]=f},setAttribute(n,v){this.attrs[n]=v},
    querySelector(){return element()},appendChild(e){this.children.push(e)},append(e){this.children.push(e)},
    replaceChildren(...e){this.children=e},focus(){this.focused=true},before(){}};
}
test('contact form accepts optional contact details, validates provided details, and creates a user-controlled draft',()=>{
  const fields={};const status=element(),button=element(),form=element();const events=[];
  for(const name of ['name','company','email','phone','service','industry','timeline','budget','message']){
    const field=element();field.value='';const wrapper=element(),err=element();
    wrapper.querySelector=()=>err;field.closest=()=>wrapper;fields[name]=field;
  }
  fields.service.options=[{text:'Free enquiry audit',value:'Free enquiry audit'}];
  form.elements=fields;form.querySelector=()=>button;
  const document={documentElement:{classList:{add(){}}},body:element(),querySelectorAll:()=>[],
    querySelector:()=>element(),createElement:()=>element(),createTextNode:t=>t,
    addEventListener(){},getElementById:id=>id==='enquiry-form'?form:status,dispatchEvent:e=>events.push(e.type)};
  vm.runInNewContext(readFileSync(new URL('../assets/js/main.js',import.meta.url),'utf8'),{
    document,window:{},location:{search:'?service=Free%20enquiry%20audit',pathname:'/contact.html'},
    sessionStorage:{getItem:()=>null},URLSearchParams,URL,setTimeout(){},Event});
  assert.equal(fields.service.value,'Free enquiry audit');
  assert.equal(button.disabled,false);
  const submit=()=>form.listeners.submit({preventDefault(){}});
  submit();assert.equal(fields.name.attrs['aria-invalid'],'true');assert.equal(events.length,0);
  Object.assign(fields.name,{value:'Test User'});fields.industry.value='Healthcare / clinic';
  fields.message.value='Fictional clinic enquiry workflow';
  fields.email.value='invalid';submit();assert.equal(fields.email.attrs['aria-invalid'],'true');
  fields.email.value='';fields.phone.value='(          )';submit();assert.equal(fields.phone.attrs['aria-invalid'],'true');
  fields.phone.value='';submit();
  assert.deepEqual(events,['sai:enquiry-prepared']);
  const link=status.children[1];const draft=new URL(link.href);
  assert.equal(draft.origin,'https://wa.me');assert.equal(draft.pathname,'/917066100748');
  assert.match(draft.searchParams.get('text'),/Email: Not provided/);
  assert.match(draft.searchParams.get('text'),/Phone: Not provided/);
  assert.equal(link.target,'_blank');assert.equal(link.focused,true);
  form.listeners.input();assert.equal(status.children.length,0);
});

test('consultation draft requires validity and emits no form values in its analytics event',()=>{
  const form=element(),date=element(),topic=element(),review=element(),send=element(),summary=element(),button=element();
  topic.options=[{value:'clinic'}];topic.selectedOptions=[{textContent:'Clinic reception'}];
  date.value='2027-12-30T12:00';
  let valid=false;form.reportValidity=()=>valid;form.querySelector=()=>button;
  send.removeAttribute=(k)=>delete send[k];const events=[];
  const document={getElementById:k=>({consult:form,when:date,topic,review,'send-request':send,summary})[k]||null,
    dispatchEvent:e=>events.push(e)};
  vm.runInNewContext(readFileSync(new URL('../assets/js/business.js',import.meta.url),'utf8'),{
    document,location:{search:'?topic=clinic'},URLSearchParams,Date,Event});
  assert.equal(topic.value,'clinic');
  form.onsubmit({preventDefault(){}});assert.equal(events.length,0);
  valid=true;form.onsubmit({preventDefault(){}});
  assert.equal(events[0].type,'sai:consultation-prepared');assert.equal(Object.hasOwn(events[0],'detail'),false);
  assert.match(new URL(send.href).searchParams.get('text'),/2027-12-30 at 12:00 IST/);
  form.oninput();assert.equal(review.hidden,true);assert.equal(send.href,undefined);
});

test('analytics records only fixed conversion events and uses isolated iframe for action page',()=>{
  const footer=element(),body=element(),events={},frame=element(),calls=[];
  frame.contentWindow={gtag:(...a)=>calls.push(a),document:{createElement:()=>element(),head:element()}};
  const document={querySelector:s=>s.startsWith('.sai-foot')?footer:null,getElementById:()=>null,
    createElement:t=>t==='iframe'?frame:element(),body,addEventListener:(n,f)=>events[n]=f,title:'Contact'};
  const storage={getItem:()=> 'allow',removeItem(){},setItem(){}};
  const context={document,location:{pathname:'/contact.html',origin:'https://shrikantaitech.github.io',search:'?service=example'},
    navigator:{},window:{localStorage:storage,sessionStorage:storage,addEventListener(){}},localStorage:storage,sessionStorage:storage,Date};
  vm.runInNewContext(readFileSync(new URL('../assets/js/analytics.js',import.meta.url),'utf8'),context);
  assert.equal(frame.src,'/assets/metrics.html');
  frame.listeners.load.call(frame);
  const config=calls.find(x=>x[0]==='config')[2];
  assert.equal(config.send_page_view,true);assert.equal(config.page_location,'https://shrikantaitech.github.io/contact.html');
  events['sai:enquiry-prepared']({detail:{message:'private fictional text'}});
  const event=calls.at(-1);assert.equal(event[1],'enquiry_prepared');assert.deepEqual(Object.keys(event[2]),['send_to']);
});
