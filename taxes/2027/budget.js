(() => {
  const el = id => document.getElementById(id);
  const input = el('assessment');
  const money = new Intl.NumberFormat('en-CA', {style:'currency', currency:'CAD'});
  const valueFormat = new Intl.NumberFormat('en-CA');
  const asDollars = cents => money.format(Math.round(cents) / 100);
  // Rounded City amounts in cents per $100,000. Calculate the monthly equivalent
  // independently from the unrounded annual estimate.
  function update() {
    const raw = input.value.trim().replace(/^\$\s*/, '');
    const amount = Number(raw.replace(/,/g,''));
    const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw) && amount > 0 && amount <= 999999999;
    el('error').hidden = valid;
    el('error').textContent = valid ? '' : 'Enter an assessed value from $1 to $999,999,999 in whole dollars.';
    input.setAttribute('aria-invalid', String(!valid));
    el('annual').textContent = valid ? asDollars(amount * 4458 / 100000) : '—';
    el('monthly').textContent = valid ? asDollars(amount * 4458 / 1200000) : '—';
    el('comparison').textContent = valid
      ? 'At $'+valueFormat.format(amount)+', the annual bill would go from '+
        asDollars(amount * 101529 / 100000)+' to '+asDollars(amount * 105987 / 100000)+'.'
      : '';
    return valid ? amount : null;
  }
  input.disabled = false;
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', update);
  input.addEventListener('blur', () => {
    const value = update();
    if (value) input.value = valueFormat.format(value);
  });
  update();
  // All advertised dates are in Eastern Standard Time. Avoid showing an expired
  // invitation when a reader returns to an old tab or loads the archive.
  function schedule() {
    const now = Date.now();
    const items = Array.from(document.querySelectorAll('[data-until]'));
    for (const item of items) item.hidden = Date.parse(item.dataset.until) <= now;
    const next = items.find(item => !item.hidden);
    el('have-a-say').hidden = !next;
    el('nextStep').hidden = !next;
    el('reviewNote').hidden = Boolean(next);
    if (next) el('nextStep').querySelector('a').textContent = next.dataset.link + ' ↓';
    return next;
  }
  let expiry;
  function reschedule() {
    clearTimeout(expiry);
    const next = schedule();
    if (next) expiry = setTimeout(reschedule, Math.min(86400000, Math.max(1, Date.parse(next.dataset.until) - Date.now())));
  }
  reschedule();
  window.addEventListener('pageshow', reschedule);
  document.addEventListener('visibilitychange', reschedule);
})();
