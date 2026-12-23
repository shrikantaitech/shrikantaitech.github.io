(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const stage = byId('workflow');
  const field = byId('enquiry');
  const language = byId('demo-language');
  const sectors = stage.querySelectorAll('[data-sector]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sector = 'clinic';
  let custom = false;
  let lastMessage = '';
  let changedSector = false;

  // Sample messages, suggested responses and the next human action.
  const scenarios = {
    clinic: {
      audit: 'Who calls back a patient who messages after the clinic closes? We’ll trace one enquiry from the first message to a confirmed appointment.',
      request: 'my clinic to handle appointment requests and callbacks',
      en: ['Check-up tomorrow?', 'Morning or afternoon? I’ll ask reception to confirm an available slot.', 'Reception · Confirm appointment time'],
      mr: ['उद्या तपासणीची वेळ मिळेल का?', 'सकाळी की दुपारी? रिसेप्शनवरून वेळ तपासून तुम्हाला कळवतील.', 'रिसेप्शन · तपासणीची वेळ निश्चित करा'],
      hi: ['कल चेकअप के लिए समय मिलेगा?', 'सुबह या दोपहर? रिसेप्शन से समय की पुष्टि के लिए आपको कॉल आएगा।', 'रिसेप्शन · अपॉइंटमेंट का समय तय करें']
    },
    laundry: {
      audit: 'How many messages does it take to arrange a pickup? We’ll follow one order from the first request through to delivery.',
      request: 'my laundry to manage pickups and order updates',
      en: ['Can you pick up two suits?', 'Which day works for you? Our pickup team will confirm the route and time.', 'Pickup team · Check route and confirm pickup'],
      mr: ['बाणेरमधून दोन सूट पिकअप कराल का?', 'कोणता दिवस सोयीचा आहे? आमची टीम मार्ग तपासून पिकअपची वेळ कळवेल.', 'पिकअप टीम · मार्ग तपासून वेळ ठरवा'],
      hi: ['दो सूट पिकअप करेंगे?', 'कौन सा दिन ठीक रहेगा? हमारी टीम रूट देखकर पिकअप का समय बताएगी।', 'पिकअप टीम · रूट और समय तय करें']
    },
    ngo: {
      audit: 'Can a new volunteer find the right coordinator? We’ll follow a sign-up from the first question to the next event.',
      request: 'our NGO to follow up with volunteers',
      en: ['Can I volunteer?', 'Which day are you free? Our coordinator will share the available shifts.', 'Coordinator · Match volunteer to a shift'],
      mr: ['स्वयंसेवक व्हायचं आहे.', 'तुम्हाला कोणता दिवस सोयीचा आहे? आमचे समन्वयक उपलब्ध वेळा कळवतील.', 'समन्वयक · स्वयंसेवकासाठी वेळ ठरवा'],
      hi: ['स्वयंसेवक कैसे बनूँ?', 'आप किस दिन आ सकते हैं? हमारे समन्वयक उपलब्ध समय बताएँगे।', 'समन्वयक · स्वयंसेवक की शिफ़्ट तय करें']
    }
  };
  const copy = {
    en: {
      labels: ['WhatsApp enquiry', 'AI assistant', 'For your team', 'Replay', 'Run demo with this message'],
      note: 'Try a sample question and press the arrow. Rule-based demo only. Nothing is sent or booked.',
      price: ['Which service do you need? Our team will check the current price for you.', 'Team · Check rates and send a quote'],
      call: ['What time would you prefer a call? I’ll pass your request to the team.', 'Team · Arrange a callback'],
      status: ['Do you have your order number? Our team can check when it will be ready.', 'Laundry desk · Check order status'],
      review: ['This needs a personal reply. I’ll flag the message for the team.', 'Team · Review enquiry and reply']
    },
    mr: {
      labels: ['WhatsApp वर चौकशी', 'AI सहाय्यक', 'तुमच्या टीमसाठी', 'पुन्हा पाहा', 'नमुना चालवा'],
      note: 'नमुना प्रश्न बदला आणि बाण दाबा. हा डेमो ठरावीक नियमांवर चालतो. मेसेज पाठवला जात नाही आणि बुकिंग होत नाही.',
      price: ['तुम्हाला कोणती सेवा हवी आहे? आमची टीम सध्याचे दर तपासून कळवेल.', 'टीम · दर तपासून ग्राहकाला कळवा'],
      call: ['फोन करण्यासाठी कोणती वेळ सोयीची आहे? मी टीमला कळवेन.', 'टीम · परत फोन करा'],
      status: ['तुमचा ऑर्डर क्रमांक आहे का? कपडे कधी तयार होतील ते टीम तपासून कळवेल.', 'लॉन्ड्री · ऑर्डरची स्थिती तपासा'],
      review: ['या प्रश्नाचं उत्तर आमची टीम देऊ शकेल. मी त्यांना कळवेन.', 'टीम · चौकशी तपासून उत्तर द्या']
    },
    hi: {
      labels: ['WhatsApp पर सवाल', 'AI सहायक', 'आपकी टीम के लिए', 'फिर देखें', 'डेमो चलाएँ'],
      note: 'सवाल बदलें और तीर दबाएँ। यह डेमो तय नियमों पर चलता है। कोई संदेश या बुकिंग नहीं भेजी जाती।',
      price: ['आपको कौन सी सेवा चाहिए? हमारी टीम मौजूदा दर जाँचकर बताएगी।', 'टीम · दर जाँचकर ग्राहक को बताएँ'],
      call: ['कॉल के लिए कौन सा समय ठीक रहेगा? मैं टीम को बता दूँगा।', 'टीम · ग्राहक को कॉल करें'],
      status: ['क्या आपके पास ऑर्डर नंबर है? टीम जाँचकर बताएगी कि कपड़े कब तैयार होंगे।', 'लॉन्ड्री · ऑर्डर की स्थिति जाँचें'],
      review: ['इस सवाल का जवाब हमारी टीम दे सकेगी। मैं उन्हें बता दूँगा।', 'टीम · सवाल पढ़कर जवाब दें']
    }
  };

  // Small, local intent matcher. Route uncertain or conflicting requests to a person.
  const vocabulary = {
    call: 'call callback phone human person agent contact speak बोलायचं बोलायचे फोन कॉल संपर्क बात बोलना',
    price: 'price prices pricing quote rate rates fee fees cost costs charges charge किती कितने कितना किंमत कीमत दर खर्च शुल्क पैसे kiti kitna',
    status: 'ready status tracking track delivery तयार स्थिती स्टेटस तैयार डिलीवरी डिलिव्हरी',
    clinic: 'appointment appointments checkup slot booking book भेट तपासणीची तपासणी अपॉइंटमेंट बुकिंग चेकअप',
    laundry: 'pickup collect collection पिकअप पिकप',
    ngo: 'volunteer volunteering volunteers स्वयंसेवक स्वयंसेविका वॉलंटियर'
  };
  function route(message) {
    const normalized = message.normalize().toLowerCase().replace(/pick[ -]up/g, 'pickup').replace(/check[ -]up/g, 'checkup');
    const words = new Set(normalized.split(/[^\p{L}\p{M}\p{N}]+/u));
    const has = list => list.split(' ').some(word => words.has(word));
    if (has('cancel cancellation reschedule change emergency urgent pain refund complaint stop रद्द बदल बदलायची तातडीने आपातकाल कॅन्सल')) return 'review';
    if (has(vocabulary.call)) return 'call';
    if (sector !== 'ngo' && has(vocabulary.price)) return 'price';
    if (sector === 'laundry' && has(vocabulary.status)) return 'status';
    return has(vocabulary[sector]) ? 'sample' : 'review';
  }

  let replayFrame = 0;
  function play() {
    const lang = language.value;
    const ui = copy[lang];
    const example = scenarios[sector][lang];
    if (!custom) field.value = example[0];
    lastMessage = field.value;
    const intent = route(lastMessage);
    const [reply, task] = intent === 'sample' ? example.slice(1) : ui[intent];
    byId('response').textContent = reply;
    byId('task').textContent = task;
    cancelAnimationFrame(replayFrame);
    stage.classList.remove('playing');
    if (!reduced.matches) {
      replayFrame = requestAnimationFrame(() => {
        replayFrame = requestAnimationFrame(() => {
          if (!reduced.matches) stage.classList.add('playing');
        });
      });
    }
    animateSignal();
  }

  function choose() {
    const lang = language.value;
    const ui = copy[lang];
    const selected = scenarios[sector];
    sectors.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.sector === sector)));
    ['question-label', 'reply-label', 'team-label'].forEach((id, i) => { byId(id).textContent = ui.labels[i]; });
    byId('replay').lastChild.textContent = ' ' + ui.labels[3];
    byId('run-demo').setAttribute('aria-label', ui.labels[4]);
    byId('demo-note').textContent = ui.note;
    for (const id of ['demo-form', 'demo-output', 'demo-note', 'replay']) byId(id).lang = lang;
    byId('audit-example').textContent = selected.audit;
    if (changedSector) {
      const request = 'Hello ShrikantAI, I’d like a free enquiry audit for ' + selected.request + '.';
      byId('audit-wa').href = 'https://wa.me/917066100748?text=' + encodeURIComponent(request);
    }
    custom = false;
    field.setCustomValidity('');
    play();
  }

  sectors.forEach(button => button.addEventListener('click', () => {
    changedSector = true;
    sector = button.dataset.sector;
    choose();
  }));
  language.addEventListener('change', choose);
  field.addEventListener('input', () => field.setCustomValidity(''));
  field.addEventListener('focus', () => { if (!custom) field.select(); });
  byId('demo-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!field.value.trim()) {
      field.setCustomValidity('Enter a sample question.');
      field.reportValidity();
      return;
    }
    custom = true;
    play();
  });
  byId('replay').addEventListener('click', () => {
    field.value = lastMessage;
    field.setCustomValidity('');
    play();
  });
  field.disabled = false;
  stage.querySelectorAll('[hidden]').forEach(control => { control.hidden = false; });

  const volume = byId('volume');
  const duration = byId('duration');
  const hours = byId('hours');
  function calculate() {
    byId('count').value = volume.value;
    byId('minutes').value = duration.value;
    const minutes = Number(volume.value) * Number(duration.value) * 22;
    const monthly = Math.round(minutes / 60 * 10) / 10;
    hours.value = monthly + (monthly === 1 ? ' hour' : ' hours');
  }
  volume.addEventListener('input', calculate);
  duration.addEventListener('input', calculate);
  calculate();
  byId('savings').hidden = false;

  // Replay starts with a burst, then settles into a slower waveform while in view.
  const canvas = byId('wave');
  const ctx = canvas.getContext('2d');
  const motion = byId('motion');
  let frame = 0;
  let paused = false;
  let visible = !('IntersectionObserver' in window);
  let phase = 0;
  function draw(t) {
    const {width, height} = canvas;
    const mid = height / 2;
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#52fdd800');
    gradient.addColorStop(.24, '#52fdd8');
    gradient.addColorStop(.47, '#85ebff');
    gradient.addColorStop(.65, '#7192ff');
    gradient.addColorStop(.82, '#b788ff');
    gradient.addColorStop(1, '#b788ff00');
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = gradient;
    ctx.globalCompositeOperation = 'lighter';
    for (let row = 0; row < 36; row++) {
      ctx.beginPath();
      ctx.lineWidth = row % 9 === 0 ? 2 : 1.2;
      ctx.globalAlpha = row % 9 === 0 ? .72 : .28;
      const phase = row / 35;
      for (let x = 0; x <= width; x += 5) {
        const u = x / width;
        const envelope = Math.sin(Math.PI * u);
        const y = mid + envelope * (
          51 * Math.sin(17 * u - 3 * t + phase * 3.8) +
          29 * Math.cos(30 * u + 1.8 * t - phase * 2) +
          15 * Math.sin(10 * u - t + phase * 9)
        );
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(width / 2, mid);
    const halo = ctx.createRadialGradient(0, 0, 45, 0, 0, 119);
    halo.addColorStop(0, '#7cfcfff5');
    halo.addColorStop(.4, '#40adff55');
    halo.addColorStop(1, '#527aff00');
    ctx.fillStyle = halo;
    ctx.fillRect(-120, -120, 240, 240);
    const core = ctx.createRadialGradient(-21, -30, 3, 0, 0, 64);
    core.addColorStop(0, '#67ffe7');
    core.addColorStop(.54, '#167ccb');
    core.addColorStop(.93, '#352894');
    core.addColorStop(1, '#c8eaff');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 64, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#9cefff99';
    ctx.lineWidth = 1.3;
    for (let n = 0; n < 4; n++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 86, 67, t * .85 + n * .42, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'white';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    for (let bar = -2; bar <= 2; bar++) {
      const h = 24 - 7 * Math.abs(bar) + 6 * Math.sin(8 * t + bar);
      ctx.beginPath();
      ctx.moveTo(bar * 13, -h);
      ctx.lineTo(bar * 13, h);
      ctx.stroke();
    }
    ctx.restore();
  }
  function animateSignal(restart = true) {
    if (!ctx) return;
    cancelAnimationFrame(frame);
    if (restart && !paused) phase = 0;
    draw(phase);
    if (reduced.matches || paused || !visible || document.hidden) return;
    let previous = performance.now();
    function update(now) {
      if (reduced.matches || paused || !visible) return;
      const burst = phase < 3;
      if (now - previous >= (burst ? 50 : 80)) {
        phase += Math.min(now - previous, 100) * (burst ? .001 : .00035);
        draw(phase);
        previous = now;
      }
      frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
  }
  document.addEventListener('visibilitychange', () => animateSignal(false));
  motion.hidden = !ctx;
  motion.addEventListener('click', () => {
    paused = !paused;
    motion.dataset.paused = String(paused);
    motion.title = paused ? 'Play waveform' : 'Pause waveform';
    motion.setAttribute('aria-label', motion.title);
    animateSignal(false);
  });
  reduced.addEventListener?.('change', () => animateSignal(false));
  if ('IntersectionObserver' in window) {
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      animateSignal(false);
    });
    visibility.observe(canvas);
  }
  choose();
  if ('IntersectionObserver' in window) {
    let initial = true;
    const entrance = new IntersectionObserver(entries => {
      const entry = entries[0];
      if (initial) {
        initial = false;
        if (entry.boundingClientRect.top <= window.innerHeight * .6) {
          entrance.disconnect();
          return;
        }
      }
      if (entry.intersectionRatio < .45) return;
      entrance.disconnect();
      if (!custom && !changedSector && field.value === lastMessage && document.activeElement !== field) play();
    }, {threshold: .45});
    entrance.observe(stage);
  }
})();
