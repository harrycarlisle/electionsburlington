(() => {
  const width = document.querySelector('#available');
  const hint = document.querySelector('#fit-result');
  width.addEventListener('input', () => {
    const cm = width.valueAsNumber;
    if (!width.value) { hint.textContent = ''; return; }
    if (!width.validity.valid || !Number.isFinite(cm)) { hint.textContent = 'Enter a width between 1 and 1,000 cm.'; return; }
    const diff = n => Math.abs(cm - n).toLocaleString('en-CA', {maximumFractionDigits:1});
    hint.textContent = [ [115, 'Standard pair'], [102, 'Smaller pair'] ].map(([n,name]) =>
      name + (cm === n ? ' fits exactly, with no extra room.' :
        cm < n ? ' needs ' + diff(n) + ' cm more.' : ' leaves ' + diff(n) + ' cm.')).join(' ');
  });

  const api = 'https://burlington-reader-poll-d30.har-a-1991.chatgpt.site/v1/carts';
  const form = document.querySelector('#vote-form');
  const notice = document.querySelector('#vote-status');
  const tally = document.querySelector('#tally');
  const results = document.querySelector('#results');
  const choices = ['yes','no','unsure'];
  const key = 'bn.carts.2027';
  const submit = form.querySelector('button');
  const get = name => { try { return localStorage.getItem(key+name); } catch { return null; } };
  const set = (name,value) => { try { localStorage.setItem(key+name,value); } catch {} };
  let id = get('.id');
  let voted = get('.recorded') === '1';
  let busy = false;
  let stopped = false;
  const refresh = async choice => {
    if (busy || (choice && (voted || stopped))) return;
    busy = true;
    submit.disabled = results.disabled = true;
    notice.textContent = choice ? 'Sending your vote…' : 'Checking results…';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const options = {credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal,cache:'no-store'};
      if (choice) {
        if(!id) { id = crypto.randomUUID(); set('.id',id); }
        options.method = 'POST';
        options.headers = {'Content-Type':'application/json'};
        options.body = JSON.stringify({choice,id});
      }
      const res = await fetch(api,options);
      if (res.status === 429) { notice.textContent = 'Voting is busy. Please try again in ten minutes.'; return; }
      if (res.status === 410) { stopped = true; form.hidden = true; notice.textContent = 'Voting has closed. You can still check results.'; return; }
      if (!res.ok) throw Error();
      const row = await res.json();
      if(!choices.every(k => Number.isSafeInteger(row.counts[k]) && row.counts[k] >= 0) || (choice && row.recorded !== true))throw Error();
      if(choice){voted=true;set('.recorded','1');}
      stopped = row.closed;
      if(stopped) try {localStorage.removeItem(key+'.id');localStorage.removeItem(key+'.recorded');}catch{}
      form.hidden = stopped || voted;
      const total = choices.reduce((s,k)=>s+row.counts[k],0);
      const message = stopped ? 'Voting has closed. ' : voted ? (row.duplicate ? 'This browser already voted. ' : 'Your vote was counted. ') : '';
      notice.textContent = message + (total ? total.toLocaleString('en-CA')+(total===1?' vote':' votes') : 'No votes yet.');
      for(const k of choices) {
        const part = document.querySelector('#result-'+k);
        part.querySelector('meter').value = total ? row.counts[k]/total : 0;
        part.querySelector('b').textContent = row.counts[k] + (total ? ' ('+Math.round(100*row.counts[k]/total)+'%)' : '');
      }
      tally.hidden = !total;
      results.textContent = 'Refresh results';
    } catch {
      notice.textContent = choice ? 'We couldn’t confirm your vote. Try again from this browser.' : 'Results are unavailable. Please try again.';
    } finally {
      clearTimeout(timer);
      busy = submit.disabled = results.disabled = false;
    }
  };
  form.addEventListener('submit', e => { e.preventDefault(); const choice = new FormData(form).get('vote'); if (choices.includes(choice)) refresh(choice); });
  results.addEventListener('click', () => refresh());
  form.hidden = voted;
  results.hidden = false;
  if(voted || Date.now() >= Date.parse('2027-02-01T05:00:00Z')) refresh();
})();
