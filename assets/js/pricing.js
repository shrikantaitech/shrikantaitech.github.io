const mr = new URLSearchParams(location.search).get('lang') === 'mr';
const t = (en, marathi) => mr ? marathi : en;
const get = id => document.getElementById(id);
if (mr) {
  document.documentElement.lang = 'mr';
  document.title = 'सेवा आणि दर | ShrikantAI Innovation';
  Object.assign(get('language'), {href:'?', lang:'en', textContent:'English'});
  document.querySelectorAll('[data-mr]').forEach(el => el.textContent = el.dataset.mr);
}
const packages = [
  ['DentalDesk',2999,999,'Clinic setup and staff training on patient recalls.','क्लिनिक सेटअप आणि फॉलोअपसाठी कर्मचाऱ्यांना प्रशिक्षण.'],
  ['WhatsApp Business',1499,499,'Business profile, greeting and quick replies.','व्यवसायाची प्रोफाइल, स्वागत संदेश आणि तयार उत्तरे.'],
  ['Google Business Profile',1499,0,'Set up hours, services and contact details. Google controls verification.','वेळा, सेवा आणि संपर्क जोडा. पडताळणी Google करते.'],
  ['WhatsApp AI',4999,1499,'Plan FAQ replies and hand off enquiries to staff.','सामान्य प्रश्नांची उत्तरे आणि पुढील चौकशी कर्मचाऱ्यांकडे.'],
  ['AI Voice Receptionist',7999,2999,'Pilot a phone enquiry and callback flow.','फोनवरील चौकशी आणि परत कॉल करण्याची प्रायोगिक सुविधा.'],
  ['Business Website',4999,499,'One page with services and a WhatsApp enquiry link.','सेवा आणि WhatsApp चौकशीची लिंक असलेले एक पान.'],
  ['Lead Follow-up',4999,1499,'Track enquiries and schedule follow-up reminders.','चौकशीची नोंद आणि पुढील संपर्कासाठी स्मरणपत्रे.']
];
const money = n => '₹'+n.toLocaleString('en-IN');
const service = get('service'), support = get('support');
function update(){
  const [,fee,monthly] = packages[service.selectedIndex];
  support.parentElement.hidden = !monthly;
  if (!monthly) support.checked = false;
  document.querySelector('output').textContent = t('Estimated first month ','पहिल्या महिन्याचा अंदाज ') + money(fee+(support.checked?monthly:0));
}
packages.forEach(([name,fee,monthly,en,ma],i)=>{
  service.add(new Option(name));
  const card = document.createElement('article');
  card.innerHTML = `<h2>${name}</h2><p>${t(en,ma)}</p><strong>${money(fee)}</strong>${t('One-time setup','एकदाच सेटअप शुल्क')}<small>${monthly ? '+'+money(monthly)+t('/month optional',' दरमहा, ऐच्छिक') : t('No monthly fee','मासिक शुल्क नाही')}</small><button>${t('Request setup','सेटअपची चौकशी करा')} →</button>`;
  card.querySelector('button').onclick = ()=>{
    service.selectedIndex=i;
    support.checked=false;
    update();
    get('quote').scrollIntoView();
    get('business').focus({preventScroll:true});
  };
  get('offers').append(card);
});
service.onchange = support.onchange = update;
update();
get('quote').onsubmit = event=>{
  event.preventDefault();
  const message = [t('Please quote for setup','सेटअपचे कोटेशन पाठवा'),service.value,get('business').value.trim(),support.checked?t('With support','सपोर्टसह'):t('Setup only','फक्त सेटअप'),document.querySelector('output').textContent].join('\n');
  location.href='https://wa.me/917066100748?text='+encodeURIComponent(message);
};
