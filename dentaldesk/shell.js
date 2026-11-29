(function(){
'use strict';
var app=document.getElementById('app');if(!app)return;
var ICO={"home": "<path d=\"M3 11l9-7 9 7\"/><path d=\"M5 10v10h14V10\"/>", "rec": "<path d=\"M21 12a9 9 0 1 1-3-6.7\"/><path d=\"M21 4v5h-5\"/>", "appt": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>", "bill": "<rect x=\"3\" y=\"6\" width=\"18\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/>", "ins": "<path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/>", "data": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2L10 21h4l.6-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z\"/>"};
function ic(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+ICO[k]+'</svg>';}
var tabs=[['home','','Overview'],['rec','','Patient Recall'],['appt','','Appointments'],['bill','','Billing'],['ins','','Insights'],['data','','Data & Settings']];
var groups={home:['copilot','radar','growth','plan','stats','clinic','add','next','search','tabs','list','feed','cta'],
rec:['recovery','chair'],appt:['booking','noshow'],bill:['billing'],ins:['growth'],data:['import','auto-root','cloudsync','storage-warn','csv','dedupe','backup','restore','share','clear']};
var idGroup={copilot:'home',radar:'home',growth:'ins',recovery:'rec',chair:'rec',booking:'appt',noshow:'appt',billing:'bill',import:'data','auto-root':'data',cloudsync:'data'};
var side=document.createElement('aside');side.className='dd-shell-side';
side.innerHTML='<div class="dd-brand"><span class="dd-brand-mark">D</span><span>DentalDesk</span></div><div class="dd-side-label">Workspace</div><nav class="dd-side-nav" aria-label="Main navigation"></nav><div class="dd-side-bottom">Clinic workspace<br><strong style="color:#e9eefb">Recall. Care. Growth.</strong><br><span>DentalDesk by ShrikantAI</span></div>';
var top=document.createElement('header');top.className='dd-topbar';top.innerHTML='<div><div class="dd-top-title" id="dd-page-title">Overview</div><div class="dd-top-sub">Your clinic, at a glance</div></div><div class="dd-top-right"><span style="font-size:12px;color:#64748b">Workspace</span><span class="dd-avatar">D</span></div>';
var nav=side.querySelector('nav'),mobile=document.createElement('nav');mobile.className='dd-mobile-nav';mobile.setAttribute('aria-label','Mobile navigation');
function makeButton(t,mob){var b=document.createElement('button');b.type='button';b.innerHTML=mob?'<span>'+ic(t[0])+'</span>'+t[2]:'<span class="nav-ico">'+ic(t[0])+'</span>'+t[2];b.addEventListener('click',function(){show(t[0]);});return b;}
tabs.forEach(function(t){nav.appendChild(makeButton(t,false));mobile.appendChild(makeButton(t,true));});
document.body.insertBefore(side,document.body.firstChild);app.parentNode.insertBefore(top,app);
document.body.appendChild(mobile);
function show(key){
 if(!groups[key])key='home';
 var all=[].slice.call(app.children);
 all.forEach(function(el){
  var id=el.id, group=idGroup[id];
  if(id==='storage-warn')group='data';
  if(el.classList.contains('dd-tools'))group='data';
  if(el.classList.contains('dd-how'))group='data';
  if(el.classList.contains('dd-feed')||el.classList.contains('dd-cta')||el.classList.contains('dd-liverow')||el.classList.contains('dd-bar')||el.classList.contains('dd-search')||el.classList.contains('dd-tabs')||el.id==='stats'||el.id==='plan'||el.id==='list')group='home';
  if(el.classList.contains('dd-recovery')||el.classList.contains('dd-chair'))group='rec';
  if(el.classList.contains('dd-booking')||el.classList.contains('dd-noshow'))group='appt';
  if(el.classList.contains('dd-billing'))group='bill';
  if(el.classList.contains('dd-import')||el.classList.contains('dd-auto')||el.classList.contains('dd-cloudsync'))group='data';
  if(group)el.classList.toggle('dd-gone',group!==key);
 });
 [nav,mobile].forEach(function(n){[].forEach.call(n.children,function(b,i){b.setAttribute('aria-current',tabs[i][0]===key?'true':'false');});});
 document.getElementById('dd-page-title').textContent=tabs.filter(function(t){return t[0]===key})[0][2];
 try{sessionStorage.setItem('sai_dd_tab',key)}catch(e){}
 window.scrollTo(0,0);
}
var saved='home';try{saved=sessionStorage.getItem('sai_dd_tab')||'home'}catch(e){}
show(saved);
})();
