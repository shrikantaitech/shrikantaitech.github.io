(() => {
  const id = key => document.getElementById(key);
  const sample = id('sample');
  if (sample) {
    const stages = sample.dataset.topic === 'sales' ? [
      ['Review the enquiry', 'Which takes more time at your clinic, returning missed calls or changing appointments?'],
      ['Agree a demo time', 'You asked about after-hours calls. Would you like to try the Marathi receptionist demo together?'],
      ['Check the agreed follow-up date', 'Would it help to go through the callback process in the proposal with your reception team?'],
      ['Stop outreach', 'Remove upcoming reminders and keep the opt-out on record.']
    ] : [
      ['Volunteer coordinator','Which area works for you? Our coordinator will confirm the next drive before you travel.'],
      ['Donor services','The finance team can check your receipt privately. Please keep bank details out of this chat.'],
      ['Support coordinator','Please keep personal details private. I’ll direct you to the support team for the next step.']
    ];
    id('phase').onchange = event => {
      const [task,draft] = stages[event.target.selectedIndex];
      id('todo').textContent = task;
      id('draft').textContent = draft;
    };
    return;
  }
  const form = id('consult'), date = id('when'), topic = id('topic');
  const selected = new URLSearchParams(location.search).get('topic');
  if ([...topic.options].some(o => o.value === selected)) topic.value = selected;
  function earliest() {
    return new Date(Date.now()+331*60000).toISOString().slice(0,16);
  }
  date.min = earliest();
  const reset = () => {
    id('review').hidden = true;
    id('send-request').removeAttribute('href');
    form.querySelector('button').hidden = false;
  };
  form.oninput = reset;
  form.onsubmit = event => {
    event.preventDefault();
    date.min = earliest();
    if (!form.reportValidity()) return;
    const message = 'Hello ShrikantAI, could we schedule a free 30-minute demo for ' +
      topic.selectedOptions[0].textContent + ' on ' + date.value.replace('T',' at ') + ' IST? Please confirm availability.';
    id('summary').textContent = message;
    id('send-request').href = 'https://wa.me/917066100748?text=' + encodeURIComponent(message);
    id('review').hidden = false;
    form.querySelector('button').hidden = true;
    document.dispatchEvent(new Event('sai:consultation-prepared'));
    id('send-request').focus();
  };
  id('send-request').onclick = event => {
    date.min = earliest();
    if (!form.reportValidity()) { event.preventDefault(); reset(); }
  };
  form.querySelector('button').disabled = false;
})();
