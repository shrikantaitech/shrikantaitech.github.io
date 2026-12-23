(() => {
  'use strict';
  const form = document.getElementById('business-tool');
  const tool = form.dataset.tool;
  const result = document.getElementById('result');
  const initial = result.innerHTML;
  const money = value => Math.round(value).toLocaleString('en-IN', {style: 'currency', currency:'INR', maximumFractionDigits:0});
  const number = value => value.toLocaleString('en-IN', {maximumFractionDigits:2});
  const fields = [...form.querySelectorAll('fieldset')];

  function render(title, value, rows, note) {
    result.innerHTML = '<span class="resource-label">' + title + '</span><strong>' + value + '</strong><dl>' +
      rows.map(([label, amount]) => '<div><dt>' + label + '</dt><dd>' + amount + '</dd></div>').join('') +
      '</dl><p>' + note + '</p>';
  }

  function calculate() {
    const [daily, days, share, rate, amount, fees, setup] = [...form.querySelectorAll('input')].map(input => input.valueAsNumber);
    if (tool === 'calls') {
      const enquiries = daily * days * share / 100;
      const sales = enquiries * rate / 100;
      render('Potential revenue at risk per month', money(sales * amount),
        [['Unreturned calls', number(daily * days)], ['Likely new enquiries', number(enquiries)], ['Potential sales', number(sales)]],
        'This estimate assumes you miss all of these sales. Track recovered bookings for a week to check the assumption.');
    } else {
      const hours = daily * days * share * rate / 6000;
      const capacity = hours * amount;
      const net = capacity - fees;
      const cost = setup + 12 * fees;
      const roi = cost ? number((12 * capacity - cost) / cost * 100) + '%' : 'No cost to divide by';
      const payback = !setup ? 'No setup fee' : net <= 0 ? 'No payback' : setup < net ? 'Under 1 month' : number(setup / net) + ' months';
      render('Net value per month', money(net),
        [['Hours freed',number(hours)], ['Value of time',money(capacity)], ['First-year ROI',roi], ['Setup payback',payback]],
        net > 0 ? 'A positive estimate values time at the hourly cost you entered. Check that your team can use those hours.' :
          'The estimated time savings do not exceed your monthly fees. Test a smaller plan before committing.');
    }
  }

  function assess() {
    const answers = new FormData(form);
    const gaps = fields.filter((field,i) => answers.get('q' + i) === '0');
    const priority = tool === 'dental' ? [1,0,2,3,4,5] : [3,4,0,1,2];
    const tips = priority.filter(i => gaps.includes(fields[i])).map(i => fields[i].dataset.tip);
    const all = !gaps.length;
    const score = fields.length - gaps.length;
    result.innerHTML = '<span class="resource-label">Checks in place</span><strong>' + score + ' / ' + fields.length +
      '</strong><h3>' + (all ? 'Run a small pilot' : 'Start here') + '</h3>';
    if (all) {
      const p = document.createElement('p');
      p.textContent = tool === 'dental' ? 'Compare missed appointments and recovered slots over four weeks. Review exceptions with the clinic owner.' :
        'Pilot one routine request with a person reviewing the replies. Compare time saved and corrections after a week.';
      result.append(p);
    } else {
      const list = document.createElement('ol');
      for (const tip of tips) {
        const item = document.createElement('li');
        item.textContent = tip;
        list.append(item);
      }
      result.append(list);
    }
  }

  function refresh() {
    if (!fields.length && form.matches(':valid')) calculate();
    else result.innerHTML = initial;
  }
  form.addEventListener('input', refresh);
  form.addEventListener('reset', () => requestAnimationFrame(refresh));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (fields.length) assess();
    else calculate();
    result.focus({preventScroll:true});
    result.scrollIntoView({block:'nearest'});
    document.dispatchEvent(new Event('sai:tool-complete'));
  });
  refresh();
  form.querySelector('[type=submit]').disabled = false;
})();
